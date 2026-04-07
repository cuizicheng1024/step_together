// 固定配置：MVP 阶段不接入地图 POI 检索，直接用可控的公园列表做下拉选择
const PARKS = [
  { id: "aosen", name: "北京奥森公园", lat: 40.0208, lng: 116.391 },
  { id: "chaoyang", name: "北京朝阳公园", lat: 39.9365, lng: 116.478 },
  { id: "longtan", name: "北京龙潭湖公园", lat: 39.8721, lng: 116.443 },
  { id: "tongzhou", name: "北京通州绿洲绿心公园", lat: 39.8827, lng: 116.723 },
  { id: "yuanboyuan", name: "北京园博园", lat: 39.8455, lng: 116.212 }
]

// 用户身份（决定首页入口与“我的”列表含义）
const ROLES = [
  { id: "volunteer", name: "志愿者" },
  { id: "runner", name: "视障跑者" }
]

module.exports = {
  PARKS,
  ROLES
}
