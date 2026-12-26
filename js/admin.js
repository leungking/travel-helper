(function () {
  var app = flarum.reg.get('core', 'admin/app');
  app.initializers.add('leungking-travel-helper-admin', function () {
    var S = function (key, type, label, help) {
      return { setting: 'leungking-travel-helper.' + key, type: type, label: label, help: help };
    };
    app.registry.for('leungking-travel-helper')
      .registerSetting(S('route_enabled', 'bool', '开启路线规划', '地铁公交合并查询页签。'))
      .registerSetting(S('border_enabled', 'bool', '开启口岸通关', '香港入境处开放数据口岸排队页签。'))
      .registerSetting(S('mainland_enabled', 'bool', '开启大陆侧实况入口', '口岸页大陆侧小程序入口卡片（复制名称/长按码图）。'))
      .registerSetting(S('mainland_qr_url', 'text', '大陆侧小程序码图片地址', '本站 /assets/travel/iqrcode.jpg，可填其它图片地址替换。'))
      .registerSetting(S('amap_enabled', 'bool', '启用高德', '高德 Web 服务路线规划。'))
      .registerSetting(S('amap_key', 'text', '高德 Web 服务 Key', '高德开放平台应用的 Web 服务 Key。只存服务器后台，不下发前端。'))
      .registerSetting(S('tencent_enabled', 'bool', '启用腾讯', '腾讯位置服务 WebServiceAPI 路线规划。'))
      .registerSetting(S('tencent_key', 'text', '腾讯 WebServiceAPI Key', '腾讯位置服务应用的 Key。只存服务器后台，不下发前端。'))
      .registerSetting(S('priority', 'text', '优先引擎', '填 amap（高德优先）或 tencent（腾讯优先），另一家自动备选。'))
      .registerSetting(S('cache_minutes', 'number', '路线缓存（分钟）', '相同起终点结果缓存时长，省额度。'))
      .registerSetting(S('border_cache_minutes', 'number', '口岸缓存（分钟）', '口岸数据缓存时长，建议 5-15。'))
      .registerSetting(S('city', 'text', '城市', '路线规划城市，如 深圳。'))
      .registerSetting(S('origin_name', 'text', '默认出发地名称', '页面显示名，如小区名。'))
      .registerSetting(S('origin_lng', 'text', '出发地经度', '实际计算坐标（GCJ-02），计算点为42栋三单元出口经度。'))
      .registerSetting(S('origin_lat', 'text', '出发地纬度', '实际计算坐标（GCJ-02），计算点为42栋三单元出口纬度。'))
      .registerSetting(S('station_name', 'text', '下三班车站', '如 碧头站。'))
      .registerSetting(S('direction_name', 'text', '下三班方向', '如 往红岭南。'))
      .registerSetting(S('first_train', 'text', '首班时间', 'HH:MM，如 06:00。'))
      .registerSetting(S('last_train', 'text', '末班时间', 'HH:MM，如 23:36。'))
      .registerSetting(S('headway_peak', 'text', '早高峰间隔（分钟）', '可填小数，如 4.5。'))
      .registerSetting(S('headway_offpeak', 'text', '平峰间隔（分钟）', '可填小数，如 6.5。'))
      .registerSetting(S('headway_evening', 'text', '晚高峰间隔（分钟）', '可填小数，如 3。'))
      .registerSetting(S('peak_windows', 'text', '高峰时段', '格式 07:00-09:30,17:30-20:00；前段用早高峰间隔，后段用晚高峰间隔。'));
  });
})();
module.exports = {};
