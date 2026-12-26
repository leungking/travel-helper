# travel-helper

Flarum extension: travel page at `/travel` with two tabs.

- Route planning (metro + bus combined) from a configurable home origin,
  via Amap Web Service or Tencent Location Service WebServiceAPI
  (admin switches, priority, server-side proxy so keys never reach the
  browser, result caching and per-IP rate limiting). Without keys the
  page shows a friendly notice instead of an error.
- Next three scheduled departures from the home station, computed from
  first/last train and per-period headways (admin configurable),
  labelled as scheduled times, not real-time.
- Border crossing waiting status from Hong Kong Immigration Department
  open data (no key), cached, Hong Kong side only.
- Rail and flight entries link out to official sites only.

## 后台配置

后台 → 扩展 → 出行助手：路线/口岸开关、高德与腾讯开关及 Key、
优先引擎、缓存分钟、城市、默认出发地与坐标、下三班车站/方向/
首末班/分时段间隔/高峰时段。Key 只存服务器后台。
