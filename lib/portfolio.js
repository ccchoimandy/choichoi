const today = new Date().toISOString().slice(0, 10);

export const marketLabels = {
  A_SHARE: "A 股",
  BOND_FUND: "债券基金"
};

export const termLabels = {
  LONG_TERM: "长期",
  SHORT_TERM: "短期"
};

export const transactionLabels = {
  BUY: "买入",
  SELL: "卖出",
  SUBSCRIBE: "申购",
  REDEEM: "赎回"
};

export const stockPoolStatusLabels = {
  WATCH: "关注",
  LONG_WATCH: "长期关注",
  OWNED: "已买",
  SWING: "波段"
};

export const stockTypeLabels = {
  FINANCE: "金融",
  CONSUMER: "消费",
  TECH: "科技",
  NEW_ENERGY: "新能源",
  HEALTHCARE: "医药",
  INDUSTRIAL: "工业",
  CYCLICAL: "周期",
  OTHER: "其他"
};

export const stockIndexOptions = [
  { code: "sh000001", name: "上证指数" },
  { code: "sz399001", name: "深证成指" },
  { code: "sh000300", name: "沪深300" },
  { code: "sz399006", name: "创业板指" }
];

export const stockLineLabels = {
  high: "高",
  middle: "中",
  suitable: "合适",
  low: "低",
  lower: "偏低"
};

const stockIndexLinePresets = {
  sh000001: {
    high: 3600,
    middle: 3400,
    suitable: 3200,
    low: 3000,
    lower: 2800
  },
  sz399001: {
    high: 11600,
    middle: 10800,
    suitable: 10000,
    low: 9400,
    lower: 8800
  },
  sh000300: {
    high: 4300,
    middle: 4000,
    suitable: 3700,
    low: 3400,
    lower: 3100
  },
  sz399006: {
    high: 2300,
    middle: 2100,
    suitable: 1900,
    low: 1750,
    lower: 1600
  }
};

const stockPriceLinePresets = {
  "600519": {
    high: 1600,
    middle: 1400,
    suitable: 1200,
    low: 1000,
    lower: 900
  },
  "300750": {
    high: 500,
    middle: 450,
    suitable: 400,
    low: 350,
    lower: 300
  }
};

export function createDefaultStockLines(referenceIndex = "sh000001") {
  const normalizedIndex = stockIndexLinePresets[referenceIndex] ? referenceIndex : "sh000001";

  return { ...stockIndexLinePresets[normalizedIndex] };
}

export function createDefaultStockPriceLines(code) {
  return { ...(stockPriceLinePresets[String(code || "").trim()] || createEmptyStockLines()) };
}

export function createEmptyStockLines() {
  return Object.keys(stockLineLabels).reduce((lines, field) => {
    lines[field] = 0;
    return lines;
  }, {});
}

export function createDefaultStockPoolSettings() {
  return {
    selectedIndex: "sh000001",
    indices: {
      sh000001: createIndexSetting("sh000001", "上证指数", createDefaultStockLines("sh000001")),
      sz399001: createIndexSetting("sz399001", "深证成指", createDefaultStockLines("sz399001")),
      sh000300: createIndexSetting("sh000300", "沪深300", createDefaultStockLines("sh000300")),
      sz399006: createIndexSetting("sz399006", "创业板指", createDefaultStockLines("sz399006"))
    }
  };
}

function createIndexSetting(code, name, lines) {
  return {
    code,
    name,
    currentValue: 0,
    changePercent: 0,
    updatedAt: "",
    lines
  };
}

export const initialData = {
  accounts: [
    {
      id: "account-alipay",
      name: "支付宝基金",
      type: "FUND_PLATFORM",
      note: "场外基金账户",
      active: true
    },
    {
      id: "account-broker",
      name: "证券账户",
      type: "BROKERAGE",
      note: "A 股交易账户",
      active: true
    }
  ],
  assets: [
    {
      id: "asset-bond-a",
      code: "110007",
      name: "示例债券基金 A",
      market: "BOND_FUND",
      type: "BOND_FUND",
      term: "LONG_TERM",
      note: "支付宝债券基金示例"
    },
    {
      id: "asset-stock-a",
      code: "600000",
      name: "示例 A 股",
      market: "A_SHARE",
      type: "STOCK",
      term: "SHORT_TERM",
      note: "A 股持仓示例"
    }
  ],
  transactions: [
    {
      id: "tx-1",
      accountId: "account-alipay",
      assetId: "asset-bond-a",
      type: "SUBSCRIBE",
      tradeDate: "2026-03-01",
      confirmDate: "2026-03-03",
      amount: 10000,
      units: 9345.7944,
      price: 1.07,
      fee: 0,
      tax: 0,
      note: "首笔申购"
    },
    {
      id: "tx-2",
      accountId: "account-broker",
      assetId: "asset-stock-a",
      type: "BUY",
      tradeDate: "2026-04-02",
      confirmDate: "2026-04-02",
      amount: 6000,
      units: 500,
      price: 12,
      fee: 5,
      tax: 0,
      note: "示例买入"
    }
  ],
  priceRecords: [
    {
      id: "price-1",
      assetId: "asset-bond-a",
      date: today,
      price: 1.05,
      source: "MANUAL",
      note: ""
    },
    {
      id: "price-2",
      assetId: "asset-stock-a",
      date: today,
      price: 12.68,
      source: "MANUAL",
      note: ""
    }
  ],
  dividends: [],
  stockPool: [
    {
      id: "pool-stock-1",
      code: "600519",
      name: "贵州茅台",
      stockType: "CONSUMER",
      status: "LONG_WATCH",
      referenceIndex: "sh000001",
      currentPrice: 0,
      changePercent: 0,
      updatedAt: "",
      lines: createDefaultStockPriceLines("600519"),
      note: "长期观察示例"
    },
    {
      id: "pool-stock-2",
      code: "300750",
      name: "宁德时代",
      stockType: "NEW_ENERGY",
      status: "SWING",
      referenceIndex: "sz399006",
      currentPrice: 0,
      changePercent: 0,
      updatedAt: "",
      lines: createDefaultStockPriceLines("300750"),
      note: "波段观察示例"
    }
  ],
  stockPoolSettings: createDefaultStockPoolSettings()
};

export function createEmptyDrafts(data = initialData) {
  const defaultAsset = data.assets[0];

  return {
    account: {
      name: "",
      type: "FUND_PLATFORM",
      note: ""
    },
    asset: {
      code: "",
      name: "",
      market: "BOND_FUND",
      type: "BOND_FUND",
      term: "LONG_TERM",
      note: ""
    },
    transaction: {
      accountId: data.accounts[0]?.id || "",
      assetId: defaultAsset?.id || "",
      assetCode: defaultAsset?.code || "",
      assetName: defaultAsset?.name || "",
      assetMarket: defaultAsset?.market || "BOND_FUND",
      assetTerm: defaultAsset?.term || "LONG_TERM",
      assetNote: defaultAsset?.note || "",
      type: defaultAsset?.market === "A_SHARE" ? "BUY" : "SUBSCRIBE",
      tradeDate: today,
      confirmDate: today,
      amount: "",
      units: "",
      price: "",
      fee: "",
      tax: "",
      note: ""
    },
    price: {
      assetId: data.assets[0]?.id || "",
      date: today,
      price: "",
      pricesByAsset: {},
      source: "MANUAL",
      note: ""
    },
    stockPool: {
      code: "",
      name: "",
      stockType: "OTHER",
      status: "WATCH",
      referenceIndex: "sh000001",
      high: "",
      middle: "",
      suitable: "",
      low: "",
      lower: "",
      note: ""
    }
  };
}

export function calculatePortfolio(data) {
  const assetById = new Map(data.assets.map((asset) => [asset.id, asset]));
  const accountById = new Map(data.accounts.map((account) => [account.id, account]));
  const latestPrices = getLatestPrices(data.priceRecords);
  const holdingMap = new Map();

  const sortedTransactions = [...data.transactions].sort((a, b) =>
    `${a.tradeDate}-${a.id}`.localeCompare(`${b.tradeDate}-${b.id}`)
  );

  for (const transaction of sortedTransactions) {
    const asset = assetById.get(transaction.assetId);
    const account = accountById.get(transaction.accountId);
    if (!asset || !account) continue;

    const key = `${transaction.accountId}:${transaction.assetId}`;
    const current = holdingMap.get(key) || {
      key,
      account,
      asset,
      units: 0,
      cost: 0,
      realizedProfit: 0
    };

    const totalCost = transaction.amount + transaction.fee + transaction.tax;
    const isIncrease = transaction.type === "BUY" || transaction.type === "SUBSCRIBE";
    const isDecrease = transaction.type === "SELL" || transaction.type === "REDEEM";

    if (isIncrease) {
      current.units += transaction.units;
      current.cost += totalCost;
    }

    if (isDecrease) {
      const unitsToReduce = Math.min(transaction.units, current.units);
      const averageCost = current.units > 0 ? current.cost / current.units : 0;
      const costOut = averageCost * unitsToReduce;
      current.units -= unitsToReduce;
      current.cost -= costOut;
      current.realizedProfit += transaction.amount - transaction.fee - transaction.tax - costOut;
    }

    holdingMap.set(key, current);
  }

  const holdings = [...holdingMap.values()]
    .filter((holding) => holding.units > 0.000001)
    .map((holding) => {
      const price = latestPrices.get(holding.asset.id)?.price || 0;
      const marketValue = holding.units * price;
      const unrealizedProfit = marketValue - holding.cost;
      const returnRate = holding.cost > 0 ? unrealizedProfit / holding.cost : 0;
      return {
        ...holding,
        currentPrice: price,
        marketValue,
        unrealizedProfit,
        returnRate,
        averageCost: holding.units > 0 ? holding.cost / holding.units : 0
      };
    })
    .sort((a, b) => b.unrealizedProfit - a.unrealizedProfit);

  const summary = holdings.reduce(
    (acc, holding) => {
      acc.invested += holding.cost;
      acc.marketValue += holding.marketValue;
      acc.unrealizedProfit += holding.unrealizedProfit;
      acc.realizedProfit += holding.realizedProfit;
      return acc;
    },
    { invested: 0, marketValue: 0, unrealizedProfit: 0, realizedProfit: 0, returnRate: 0 }
  );
  summary.returnRate = summary.invested > 0 ? summary.unrealizedProfit / summary.invested : 0;

  return {
    holdings,
    summary,
    marketSegments: buildSegments(holdings, (holding) => marketLabels[holding.asset.market]),
    termSegments: buildSegments(holdings, (holding) => termLabels[holding.asset.term]),
    accountSegments: buildSegments(holdings, (holding) => holding.account.name)
  };
}

function getLatestPrices(priceRecords) {
  const latest = new Map();
  for (const record of priceRecords) {
    const previous = latest.get(record.assetId);
    if (!previous || record.date >= previous.date) {
      latest.set(record.assetId, record);
    }
  }
  return latest;
}

function buildSegments(holdings, getLabel) {
  const total = holdings.reduce((sum, holding) => sum + holding.marketValue, 0);
  const grouped = new Map();
  for (const holding of holdings) {
    const label = getLabel(holding);
    grouped.set(label, (grouped.get(label) || 0) + holding.marketValue);
  }
  return [...grouped.entries()]
    .map(([label, value]) => ({ label, value, percent: total > 0 ? value / total : 0 }))
    .sort((a, b) => b.value - a.value);
}

export function formatCurrency(value) {
  const safeValue = Number.isFinite(value) ? value : 0;
  return new Intl.NumberFormat("zh-CN", {
    style: "currency",
    currency: "CNY",
    maximumFractionDigits: Math.abs(safeValue) >= 1000 ? 0 : 2
  }).format(safeValue);
}

export function formatPercent(value) {
  return new Intl.NumberFormat("zh-CN", {
    style: "percent",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }).format(Number.isFinite(value) ? value : 0);
}

export function formatNumber(value) {
  return new Intl.NumberFormat("zh-CN", {
    maximumFractionDigits: 4
  }).format(Number.isFinite(value) ? value : 0);
}
