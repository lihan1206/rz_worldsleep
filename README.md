# WorldSleep 世界睡眠整合疗法 WST-I 体系系统

## 🛠 技术栈
- Frontend: React 19 + TypeScript + Vite + Ant Design + Recharts
- Backend: Node.js + Express + TypeScript + Prisma ORM + JWT
- Database: MySQL 8.0 + Redis 7

## 🚀 启动指南 (How to Run)
1. 确保 Docker Desktop 已启动。
2. 在项目根目录执行：`docker compose up --build`
3. 首次启动会自动完成：依赖安装、数据库结构同步、初始化种子数据。

## 🔗 服务地址 (Services)
- Frontend: http://localhost:13000
- Backend API: http://localhost:18000/api
- Backend Swagger: http://localhost:13000/docs
- Database: localhost:13306 (user: root / pass: root)
- Redis: localhost:16379

## 🧪 测试账号
- 管理员: `13800000000` / `123456`
- 医生: `13800000001` / `123456`
- 普通用户: `13800000002` / `123456`

## 📦 已实现核心模块
- 用户管理：注册、登录、个人信息维护、角色权限控制（RBAC）
- 睡眠评估：7 项量表评分、自动风险分层、评估建议生成
- 睡眠数据采集：真实数据库记录入睡/醒来时间、环境和行为因子
- WST-I 干预计划：医生创建计划与任务、用户任务打卡
- 医生工作台：患者列表查看、计划下发
- 数据概览：睡眠趋势图、关键指标统计

## 🧱 工程规范落实
- 全链路容器化：前端、后端、MySQL、Redis 全部由 `docker-compose.yml` 管理
- 零 Mock：核心页面全部来自真实数据库读写
- 中文文案：所有用户可见提示与交互文本均为中文
- 删除提示 UI：删除睡眠记录使用 Ant Design `Popconfirm` 交互确认
- 健壮性：后端统一错误处理，前端 Error Boundary + 消息提示 + 骨架屏
