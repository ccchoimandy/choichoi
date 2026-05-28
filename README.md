# 小金库

个人基金与股票投资记录网页。第一版支持 A 股、支付宝债券基金、长期/短期资产分类、多账户、固定登录、交易流水、持仓汇总、手动价格/净值和资产配置统计。

## 本地运行

```bash
npm install
npm run dev
```

打开 `http://localhost:3000`，使用 `admin / 123` 登录。

## Vercel 部署

1. 先把项目推送到 GitHub。
2. 在 Vercel 中选择 `Import Project`，连接这个 GitHub 仓库。
3. Framework Preset 选择 `Next.js`。
4. Build Command 使用默认的 `npm run build`。
5. 部署完成后即可访问 Vercel 生成的网址。

当前版本的数据保存在访问者浏览器的 `localStorage`，不同设备和不同浏览器之间不会自动同步。

## 当前版本

- 数据默认保存在浏览器 `localStorage`，便于先跑通录入和统计体验。
- `docs/supabase-schema.sql` 是后续切到 Supabase/PostgreSQL 的数据库草案。
- 固定账号是第一版临时方案。部署到公网前，应改成服务端校验和安全密码存储。

## 第一版功能

- 看板：总投入、当前市值、浮动盈亏、收益率、资产配置饼图。
- 持仓：按账户、市场、长期/短期筛选。
- 交易：A 股买入/卖出，债券基金申购/赎回。
- 资产：维护代码、名称、市场和长期/短期分类。
- 账户：维护多个投资账户。
- 价格：手动维护股票价格和基金净值，预留自动来源字段。
