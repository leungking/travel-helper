<?php
use Flarum\Extend;
use Hooey\TravelHelper\Controller\TravelController;
return [
    (new Extend\Frontend('forum'))->js(__DIR__.'/js/forum.js')->route('/travel', 'hooey.travel'),
    (new Extend\Frontend('admin'))->js(__DIR__.'/js/admin.js'),
    (new Extend\Routes('api'))
        ->get('/hooey/travel/route', 'hooey.travel.route', TravelController::class)
        ->get('/hooey/travel/border', 'hooey.travel.border', TravelController::class),
    (new Extend\Settings())
        ->default('leungking-travel-helper.route_enabled', '1')
        ->default('leungking-travel-helper.border_enabled', '1')
        ->default('leungking-travel-helper.mainland_enabled', '1')
        ->default('leungking-travel-helper.mainland_qr_url', 'https://ka.sz.gov.cn/theme/images/index_qrcode/iqrcode.png')
        ->default('leungking-travel-helper.amap_enabled', '1')
        ->default('leungking-travel-helper.amap_key', '')
        ->default('leungking-travel-helper.tencent_enabled', '1')
        ->default('leungking-travel-helper.tencent_key', '')
        ->default('leungking-travel-helper.priority', 'amap')
        ->default('leungking-travel-helper.cache_minutes', '60')
        ->default('leungking-travel-helper.border_cache_minutes', '10')
        ->default('leungking-travel-helper.city', '深圳')
        ->default('leungking-travel-helper.origin_name', '')
        ->default('leungking-travel-helper.origin_lng', '')
        ->default('leungking-travel-helper.origin_lat', '')
        ->default('leungking-travel-helper.station_name', '')
        ->default('leungking-travel-helper.direction_name', '')
        ->default('leungking-travel-helper.first_train', '06:00')
        ->default('leungking-travel-helper.last_train', '23:36')
        ->default('leungking-travel-helper.headway_peak', '4.5')
        ->default('leungking-travel-helper.headway_offpeak', '6.5')
        ->default('leungking-travel-helper.headway_evening', '3')
        ->default('leungking-travel-helper.peak_windows', '07:00-09:30,17:30-20:00')
        ->serializeToForum('travelRouteEnabled', 'leungking-travel-helper.route_enabled')
        ->serializeToForum('travelBorderEnabled', 'leungking-travel-helper.border_enabled')
        ->serializeToForum('travelMainlandEnabled', 'leungking-travel-helper.mainland_enabled')
        ->serializeToForum('travelMainlandQrUrl', 'leungking-travel-helper.mainland_qr_url')
        ->serializeToForum('travelOriginName', 'leungking-travel-helper.origin_name')
        ->serializeToForum('travelStationName', 'leungking-travel-helper.station_name')
        ->serializeToForum('travelDirectionName', 'leungking-travel-helper.direction_name')
        ->serializeToForum('travelFirstTrain', 'leungking-travel-helper.first_train')
        ->serializeToForum('travelLastTrain', 'leungking-travel-helper.last_train')
        ->serializeToForum('travelHeadwayPeak', 'leungking-travel-helper.headway_peak')
        ->serializeToForum('travelHeadwayOffpeak', 'leungking-travel-helper.headway_offpeak')
        ->serializeToForum('travelHeadwayEvening', 'leungking-travel-helper.headway_evening')
        ->serializeToForum('travelPeakWindows', 'leungking-travel-helper.peak_windows'),
    (new Extend\Locales(__DIR__.'/locale')),
];
