// 活动状态码（存储用）与状态文案（展示用）
const ACTIVITY_STATUS = {
  WAITING: "待同行",
  PENDING_CONTACT: "待联络确认",
  MATCHED: "匹配成功待出行",
  COMPLETED: "已完成",
  CANCELED: "已取消"
}

// 状态对应的标签样式（见 app.wxss 的 tag-*）
const STATUS_TAG_CLASS = {
  WAITING: "tag-blue",
  PENDING_CONTACT: "tag-orange",
  MATCHED: "tag-green",
  COMPLETED: "tag-gray",
  CANCELED: "tag-gray"
}

module.exports = {
  ACTIVITY_STATUS,
  STATUS_TAG_CLASS
}
