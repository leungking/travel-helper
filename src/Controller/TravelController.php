<?php
namespace Hooey\TravelHelper\Controller;
use Flarum\Settings\SettingsRepositoryInterface;
use Laminas\Diactoros\Response\JsonResponse;
use Psr\Http\Message\ResponseInterface;
use Psr\Http\Message\ServerRequestInterface;
use Psr\Http\Server\RequestHandlerInterface;
/**
 * Server-side proxy for map route planning (keys never reach the
 * browser) and Hong Kong border waiting status (open data, no key).
 * Results are file-cached; route queries are rate limited per IP.
 */
class TravelController implements RequestHandlerInterface
{
    private const BORDER_POINTS = [
        'LWS' => ['罗湖', '06:30-24:00'],
        'LSC' => ['福田（落马洲支线）', '06:30-22:30'],
        'SBC' => ['深圳湾', '06:30-24:00'],
        'HGP' => ['皇岗', '24小时'],
        'HYW' => ['莲塘（香园围）', '07:00-22:00'],
        'LMC' => ['落马洲', '06:30-22:30'],
        'MKT' => ['文锦渡', '07:00-22:00'],
        'STK' => ['沙头角', '07:00-22:00'],
        'HZM' => ['港珠澳大桥', '24小时'],
    ];
    public function __construct(private SettingsRepositoryInterface $settings) {}
    private function get(string $key, string $default = ''): string
    {
        $v = $this->settings->get('leungking-travel-helper.'.$key, $default);
        return $v === null ? $default : (string) $v;
    }
    private function on(string $key): bool { return $this->get($key, '1') !== '0'; }
    public function handle(ServerRequestInterface $request): ResponseInterface
    {
        if (str_ends_with($request->getUri()->getPath(), '/border')) return $this->border();
        return $this->route($request);
    }
    private function cacheDir(): string
    {
        $dir = dirname(__DIR__, 5).'/storage/travel-helper';
        if (!is_dir($dir)) @mkdir($dir, 0775, true);
        if (!is_dir($dir) || !is_writable($dir)) $dir = sys_get_temp_dir().'/travel-helper';
        if (!is_dir($dir)) @mkdir($dir, 0775, true);
        return $dir;
    }
    private function cacheGet(string $key, int $ttlMin): ?array
    {
        $f = $this->cacheDir().'/'.sha1($key).'.json';
        if (!is_file($f) || time() - filemtime($f) > $ttlMin * 60) return null;
        $j = json_decode((string) @file_get_contents($f), true);
        return is_array($j) ? $j : null;
    }
    private function cachePut(string $key, array $data): void
    {
        @file_put_contents($this->cacheDir().'/'.sha1($key).'.json', json_encode($data, JSON_UNESCAPED_UNICODE), LOCK_EX);
    }
    private function httpJson(string $url): ?array
    {
        $ch = curl_init($url);
        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 8, CURLOPT_CONNECTTIMEOUT => 4,
            CURLOPT_USERAGENT => 'travel-helper/1.0',
        ]);
        $body = curl_exec($ch);
        $code = (int) curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
        curl_close($ch);
        if ($body === false || $code !== 200) return null;
        $j = json_decode((string) $body, true);
        return is_array($j) ? $j : null;
    }
    private function rateLimited(ServerRequestInterface $request): bool
    {
        $ip = (string) ($request->getServerParams()['REMOTE_ADDR'] ?? 'unknown');
        $f = $this->cacheDir().'/rl-'.sha1($ip).'.json';
        $now = time(); $hits = [];
        if (is_file($f)) $hits = json_decode((string) @file_get_contents($f), true) ?: [];
        $hits = array_values(array_filter($hits, fn ($t) => $now - (int) $t < 3600));
        if (count($hits) >= 60) return true;
        $hits[] = $now;
        @file_put_contents($f, json_encode($hits), LOCK_EX);
        return false;
    }
    private function route(ServerRequestInterface $request): ResponseInterface
    {
        if (!$this->on('route_enabled')) return new JsonResponse(['error' => 'disabled', 'plans' => []]);
        $q = $request->getQueryParams();
        $dest = mb_substr(trim((string) ($q['dest'] ?? '')), 0, 60);
        $lng = isset($q['lng']) ? (float) $q['lng'] : null;
        $lat = isset($q['lat']) ? (float) $q['lat'] : null;
        if ($dest === '' && ($lng === null || $lat === null)) return new JsonResponse(['error' => 'no_dest', 'plans' => []]);
        $providers = [];
        $amap = ['name' => 'amap', 'label' => '高德地图', 'key' => trim($this->get('amap_key'))];
        $tencent = ['name' => 'tencent', 'label' => '腾讯地图', 'key' => trim($this->get('tencent_key'))];
        $order = $this->get('priority', 'amap') === 'tencent' ? [$tencent, $amap] : [$amap, $tencent];
        foreach ($order as $p) {
            if ($this->on($p['name'].'_enabled') && $p['key'] !== '') $providers[] = $p;
        }
        if (!$providers) return new JsonResponse(['error' => 'no_key', 'plans' => []]);
        $ttl = max(1, (int) $this->get('cache_minutes', '60'));
        [$olng, $olat] = $this->origin();
        $cacheKey = 'route|'.$dest.'|'.$lng.'|'.$lat.'|'.$providers[0]['name'].'|'.$olng.','.$olat;
        if ($hit = $this->cacheGet($cacheKey, $ttl)) return new JsonResponse($hit);
        if ($this->rateLimited($request)) return new JsonResponse(['error' => 'rate_limited', 'plans' => []], 429);
        foreach ($providers as $p) {
            $plans = $p['name'] === 'amap'
                ? $this->amapRoute($p['key'], $dest, $lng, $lat)
                : $this->tencentRoute($p['key'], $dest, $lng, $lat);
            if ($plans) {
                $out = ['provider' => $p['label'], 'plans' => array_slice($plans, 0, 4)];
                $this->cachePut($cacheKey, $out);
                return new JsonResponse($out);
            }
        }
        return new JsonResponse(['error' => 'no_route', 'plans' => []]);
    }
    private function origin(): array
    {
        return [(float) $this->get('origin_lng'), (float) $this->get('origin_lat')];
    }
    private function fmtDist(float $m): string
    {
        return $m >= 1000 ? round($m / 1000, 1).' 公里' : (int) round($m).' 米';
    }
    private function amapRoute(string $key, string $dest, ?float $lng, ?float $lat): array
    {
        $city = $this->get('city', '深圳');
        if ($lng === null || $lat === null) {
            $j = $this->httpJson('https://restapi.amap.com/v5/place/text?'.http_build_query([
                'key' => $key, 'keywords' => $dest, 'region' => $city.'市', 'city_limit' => 'true', 'page_size' => 1,
            ]));
            $loc = $j['pois'][0]['location'] ?? '';
            if (!$loc) {
                $j = $this->httpJson('https://restapi.amap.com/v3/geocode/geo?'.http_build_query([
                    'key' => $key, 'address' => $city.$dest, 'city' => $city,
                ]));
                $loc = $j['geocodes'][0]['location'] ?? '';
            }
            if (!$loc) return [];
            [$lng, $lat] = array_map('floatval', explode(',', $loc));
        }
        [$olng, $olat] = $this->origin();
        if (!$olng || !$olat) return [];
        $j = $this->httpJson('https://restapi.amap.com/v3/direction/transit/integrated?'.http_build_query([
            'key' => $key, 'origin' => $olng.','.$olat, 'destination' => $lng.','.$lat,
            'city' => $city, 'strategy' => 0,
        ]));
        if (($j['status'] ?? '') !== '1') return [];
        $plans = [];
        foreach ($j['route']['transits'] ?? [] as $t) {
            $segs = []; $legs = 0;
            foreach ($t['segments'] ?? [] as $s) {
                if (!empty($s['walking']['distance']) && (float) $s['walking']['distance'] > 30) {
                    $segs[] = ['type' => 'walk', 'distance' => $this->fmtDist((float) $s['walking']['distance']), 'duration' => max(1, (int) round(((float) ($s['walking']['duration'] ?? 0)) / 60))];
                }
                $line = $s['bus']['buslines'][0] ?? null;
                if ($line) {
                    $legs++;
                    $segs[] = [
                        'type' => 'transit',
                        'line' => preg_replace('/\(.*\)$/u', '', (string) ($line['name'] ?? '')),
                        'from' => $line['departure_stop']['name'] ?? '',
                        'to' => $line['arrival_stop']['name'] ?? '',
                        'stops' => isset($line['via_num']) ? (int) $line['via_num'] + 1 : '',
                    ];
                }
                if (!empty($s['railway']['name'])) {
                    $legs++;
                    $segs[] = ['type' => 'transit', 'line' => $s['railway']['name'],
                        'from' => $s['railway']['departure_stop']['name'] ?? '',
                        'to' => $s['railway']['arrival_stop']['name'] ?? '', 'stops' => ''];
                }
            }
            $plans[] = [
                'duration' => (int) round(((float) ($t['duration'] ?? 0)) / 60),
                'fare' => isset($t['cost']) && (float) $t['cost'] > 0 ? rtrim(rtrim(number_format((float) $t['cost'], 1), '0'), '.') : '',
                'walking' => isset($t['walking_distance']) ? $this->fmtDist((float) $t['walking_distance']) : '',
                'transfers' => max(0, $legs - 1),
                'segments' => $segs,
            ];
        }
        return $plans;
    }
    private function tencentRoute(string $key, string $dest, ?float $lng, ?float $lat): array
    {
        $city = $this->get('city', '深圳');
        if ($lng === null || $lat === null) {
            $j = $this->httpJson('https://apis.map.qq.com/ws/place/v1/suggestion?'.http_build_query([
                'key' => $key, 'keyword' => $dest, 'region' => $city,
            ]));
            $loc = $j['data'][0]['location'] ?? null;
            if (!$loc) {
                $j = $this->httpJson('https://apis.map.qq.com/ws/geocoder/v1/?'.http_build_query([
                    'key' => $key, 'address' => $city.$dest,
                ]));
                $loc = $j['result']['location'] ?? null;
            }
            if (!$loc) return [];
            $lng = (float) $loc['lng']; $lat = (float) $loc['lat'];
        }
        [$olng, $olat] = $this->origin();
        if (!$olng || !$olat) return [];
        $j = $this->httpJson('https://apis.map.qq.com/ws/direction/v1/transit/?'.http_build_query([
            'key' => $key, 'from' => $olat.','.$olng, 'to' => $lat.','.$lng, 'policy' => 'RECOMMEND',
        ]));
        if (($j['status'] ?? -1) !== 0) return [];
        $plans = [];
        foreach ($j['result']['routes'] ?? [] as $r) {
            $segs = []; $legs = 0; $fare = 0.0; $fareKnown = true; $walk = 0.0;
            foreach ($r['steps'] ?? [] as $s) {
                if (($s['mode'] ?? '') === 'WALKING') {
                    $walk += (float) ($s['distance'] ?? 0);
                    if ((float) ($s['distance'] ?? 0) > 30) {
                        $segs[] = ['type' => 'walk', 'distance' => $this->fmtDist((float) $s['distance']), 'duration' => max(1, (int) round((float) ($s['duration'] ?? 0)))];
                    }
                } elseif (($s['mode'] ?? '') === 'TRANSIT') {
                    $line = $s['lines'][0] ?? null;
                    if (!$line) continue;
                    $legs++;
                    $price = $line['price'] ?? -1;
                    if ($price === -1 || $price === null) $fareKnown = false;
                    else $fare += ($line['vehicle'] ?? '') === 'RAIL' ? (float) $price : (float) $price / 100;
                    $segs[] = ['type' => 'transit', 'line' => $line['title'] ?? '',
                        'from' => $line['geton']['title'] ?? '', 'to' => $line['getoff']['title'] ?? '',
                        'stops' => $line['station_count'] ?? ''];
                }
            }
            $plans[] = [
                'duration' => (int) round((float) ($r['duration'] ?? 0)),
                'fare' => $fareKnown && $fare > 0 ? rtrim(rtrim(number_format($fare, 1), '0'), '.') : '',
                'walking' => $walk > 0 ? $this->fmtDist($walk) : '',
                'transfers' => max(0, $legs - 1),
                'segments' => $segs,
            ];
        }
        return $plans;
    }
    private function border(): ResponseInterface
    {
        if (!$this->on('border_enabled')) return new JsonResponse(['points' => []]);
        $ttl = max(1, (int) $this->get('border_cache_minutes', '10'));
        if ($hit = $this->cacheGet('border', $ttl)) return new JsonResponse($hit);
        // Visitor file: thresholds suit mainland visitors heading south.
        $j = $this->httpJson('https://secure1.info.gov.hk/immd/mobileapps/2bb9ae17/data/CPQueueTimeV.json');
        if (!$j) {
            $stale = $this->cacheGet('border', 24 * 60);
            return new JsonResponse($stale ?: ['points' => []]);
        }
        $levels = [0 => ['green', '畅顺 <30分钟'], 1 => ['yellow', '繁忙 <45分钟'],
            2 => ['red', '非常繁忙 ≥45分钟'], 4 => ['grey', '系统维护'], 99 => ['grey', '非服务时间']];
        $points = [];
        foreach (self::BORDER_POINTS as $code => [$name, $hours]) {
            $arr = $j[$code]['arrQueue'] ?? null;
            $dep = $j[$code]['depQueue'] ?? null;
            if ($arr === null) continue;
            [$level, $label] = $levels[(int) $arr] ?? ['grey', '未知'];
            $depLabel = isset($levels[(int) $dep]) ? $levels[(int) $dep][1] : '未知';
            $rank = fn ($v) => [0 => 0, 1 => 1, 2 => 2, 4 => 3, 99 => 4][(int) $v] ?? 3;
            $points[] = ['code' => $code, 'name' => $name, 'level' => $level,
                'label' => '入境香港：'.$label, 'detail' => '出境香港：'.$depLabel, 'hours' => $hours,
                '_rank' => min($rank($arr), $rank($dep))];
        }
        usort($points, fn ($a, $b) => $a['_rank'] <=> $b['_rank']);
        foreach ($points as &$pt) unset($pt['_rank']);
        $out = ['points' => $points, 'updated' => date('Y-m-d H:i', time() + 8 * 3600 - (int) date('Z'))];
        if ($points) $this->cachePut('border', $out);
        return new JsonResponse($out);
    }
}
