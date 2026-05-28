"use client";

import { useEffect, useMemo, useState } from "react";
import {
  calculatePortfolio,
  createEmptyDrafts,
  createDefaultStockPoolSettings,
  createDefaultStockPriceLines,
  createEmptyStockLines,
  formatCurrency,
  formatNumber,
  formatPercent,
  initialData,
  marketLabels,
  stockIndexOptions,
  stockLineLabels,
  stockPoolStatusLabels,
  stockTypeLabels,
  termLabels,
  transactionLabels
} from "../lib/portfolio";

const storageKey = "xiao-jinku-data-v1";
const sessionKey = "xiao-jinku-session-v1";

const tabs = [
  { id: "dashboard", label: "首页", icon: "home" },
  { id: "holdings", label: "持仓", icon: "portfolio" },
  { id: "stockPool", label: "股票池", icon: "watchlist" },
  { id: "transactions", label: "交易", icon: "transfer" },
  { id: "accounts", label: "账户", icon: "user" },
  { id: "prices", label: "价格", icon: "price" }
];

export default function Home() {
  const [authenticated, setAuthenticated] = useState(false);
  const [login, setLogin] = useState({ username: "admin", password: "" });
  const [loginError, setLoginError] = useState("");
  const [activeTab, setActiveTab] = useState("dashboard");
  const [data, setData] = useState(initialData);
  const [drafts, setDrafts] = useState(createEmptyDrafts());
  const [editing, setEditing] = useState({});
  const [modal, setModal] = useState(null);
  const [filters, setFilters] = useState({ accountId: "all", market: "all", term: "all" });
  const [dashboardAccountId, setDashboardAccountId] = useState("all");
  const [lastSyncLabel, setLastSyncLabel] = useState("今天 08:30");
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [dashboardAccountMenuOpen, setDashboardAccountMenuOpen] = useState(false);
  const [stockPoolStatusFilter, setStockPoolStatusFilter] = useState("all");
  const [stockPoolRefreshState, setStockPoolRefreshState] = useState({
    loading: false,
    message: "",
    tone: "primary"
  });
  const [stockPoolAutoRefreshed, setStockPoolAutoRefreshed] = useState(false);

  useEffect(() => {
    setAuthenticated(sessionStorage.getItem(sessionKey) === "authenticated");
    const saved = localStorage.getItem(storageKey);
    if (saved) {
      try {
        setData(normalizeDemoData(JSON.parse(saved)));
      } catch {
        setData(initialData);
      }
    }
  }, []);

  useEffect(() => {
    localStorage.setItem(storageKey, JSON.stringify(data));
  }, [data]);

  useEffect(() => {
    if (activeTab === "assets") {
      setActiveTab("transactions");
    }
  }, [activeTab]);

  useEffect(() => {
    if (dashboardAccountId !== "all" && !data.accounts.some((account) => account.id === dashboardAccountId)) {
      setDashboardAccountId("all");
    }
  }, [dashboardAccountId, data.accounts]);

  useEffect(() => {
    setDashboardAccountMenuOpen(false);
  }, [activeTab]);

  useEffect(() => {
    if (activeTab === "stockPool" && !stockPoolAutoRefreshed) {
      setStockPoolAutoRefreshed(true);
      refreshStockPoolQuotes("auto");
    }
  }, [activeTab, stockPoolAutoRefreshed]);

  const portfolio = useMemo(() => calculatePortfolio(data), [data]);
  const dashboardData = useMemo(() => {
    if (dashboardAccountId === "all") return data;
    return {
      ...data,
      transactions: data.transactions.filter((transaction) => transaction.accountId === dashboardAccountId),
      dividends: data.dividends.filter((dividend) => dividend.accountId === dashboardAccountId)
    };
  }, [dashboardAccountId, data]);
  const dashboardPortfolio = useMemo(() => calculatePortfolio(dashboardData), [dashboardData]);

  const filteredHoldings = portfolio.holdings.filter((holding) => {
    const accountOk = filters.accountId === "all" || holding.account.id === filters.accountId;
    const marketOk = filters.market === "all" || holding.asset.market === filters.market;
    const termOk = filters.term === "all" || holding.asset.term === filters.term;
    return accountOk && marketOk && termOk;
  });
  const heldPriceAssets = useMemo(() => {
    const assetMap = new Map();
    for (const holding of portfolio.holdings) {
      assetMap.set(holding.asset.id, holding.asset);
    }
    return [...assetMap.values()];
  }, [portfolio.holdings]);
  const filteredStockPool = useMemo(() => {
    const pool = data.stockPool || [];
    if (stockPoolStatusFilter === "all") return pool;
    return pool.filter((stock) => stock.status === stockPoolStatusFilter);
  }, [data.stockPool, stockPoolStatusFilter]);
  const stockPoolSettings = useMemo(
    () => normalizeStockPoolSettings(data.stockPoolSettings),
    [data.stockPoolSettings]
  );

  function handleLogin(event) {
    event.preventDefault();
    submitLogin(event.currentTarget);
  }

  function handleLoginClick(event) {
    if (event.currentTarget.form) {
      submitLogin(event.currentTarget.form);
    }
  }

  function submitLogin(form) {
    const formData = new FormData(form);
    const username = String(formData.get("username") || login.username);
    const password = String(formData.get("password") || login.password);
    if (username === "admin" && password === "123") {
      sessionStorage.setItem(sessionKey, "authenticated");
      setAuthenticated(true);
      setLoginError("");
      return;
    }
    setLoginError("账号或密码不正确");
  }

  function logout() {
    sessionStorage.removeItem(sessionKey);
    setAuthenticated(false);
    setLogin({ username: "admin", password: "" });
    setAccountMenuOpen(false);
  }

  function resetDemoData() {
    setData(initialData);
    setDrafts(createEmptyDrafts());
    setEditing({});
    setModal(null);
    setDashboardAccountId("all");
  }

  function syncData() {
    setLastSyncLabel(formatSyncTime(new Date()));
  }

  function setDraft(section, field, value) {
    setDrafts((current) => ({
      ...current,
      [section]: { ...current[section], [field]: value }
    }));
  }

  function setStockPoolCode(value) {
    setDraft("stockPool", "code", value);
    const normalizedCode = normalizeStockCode(value);
    if (normalizedCode.length !== 6) return;

    const symbol = getStockQuoteSymbol(normalizedCode);
    if (!symbol) return;

    loadTencentQuotes([symbol])
      .then((quotes) => {
        const quote = quotes.get(symbol);
        if (!quote?.name) return;
        setDrafts((current) => {
          const currentDraft = current.stockPool || {};
          const currentCode = normalizeStockCode(currentDraft.code);
          const currentName = String(currentDraft.name || "").trim();
          if (currentCode !== normalizedCode || currentName) return current;
          return {
            ...current,
            stockPool: {
              ...currentDraft,
              name: quote.name
            }
          };
        });
      })
      .catch(() => {});
  }

  function openCreate(section) {
    setEditing((current) => ({ ...current, [section]: null }));
    setDrafts((current) => ({
      ...current,
      [section]: section === "price" ? createBulkPriceDraft() : createEmptyDrafts(data)[section]
    }));
    setModal(section);
  }

  function closeEditor(section) {
    setModal(null);
    setEditing((current) => ({ ...current, [section]: null }));
    setDrafts((current) => ({ ...current, [section]: createEmptyDrafts(data)[section] }));
  }

  function createBulkPriceDraft() {
    const draft = createEmptyDrafts(data).price;
    return {
      ...draft,
      assetId: heldPriceAssets[0]?.id || draft.assetId,
      pricesByAsset: heldPriceAssets.reduce(
        (prices, asset) => ({ ...prices, [asset.id]: "" }),
        {}
      )
    };
  }

  function saveAccount(event) {
    event.preventDefault();
    const draft = drafts.account;
    if (!draft.name.trim()) return;
    const item = {
      id: editing.account || crypto.randomUUID(),
      name: draft.name.trim(),
      type: draft.type,
      note: draft.note.trim(),
      active: true
    };
    setData((current) => ({
      ...current,
      accounts: editing.account
        ? current.accounts.map((account) => (account.id === editing.account ? item : account))
        : [item, ...current.accounts]
    }));
    setDrafts((current) => ({ ...current, account: createEmptyDrafts().account }));
    setEditing((current) => ({ ...current, account: null }));
    setModal(null);
  }

  function editAccount(account) {
    setEditing((current) => ({ ...current, account: account.id }));
    setDrafts((current) => ({ ...current, account: { ...account } }));
    setModal("account");
  }

  function deleteAccount(id) {
    setData((current) => ({
      ...current,
      accounts: current.accounts.filter((account) => account.id !== id),
      transactions: current.transactions.filter((transaction) => transaction.accountId !== id),
      dividends: current.dividends.filter((dividend) => dividend.accountId !== id)
    }));
  }

  function saveAsset(event) {
    event.preventDefault();
    const draft = drafts.asset;
    if (!draft.name.trim() || !draft.code.trim()) return;
    const item = {
      id: editing.asset || crypto.randomUUID(),
      code: draft.code.trim(),
      name: draft.name.trim(),
      market: draft.market,
      type: draft.market === "A_SHARE" ? "STOCK" : "BOND_FUND",
      term: draft.term,
      note: draft.note.trim()
    };
    setData((current) => ({
      ...current,
      assets: editing.asset
        ? current.assets.map((asset) => (asset.id === editing.asset ? item : asset))
        : [item, ...current.assets]
    }));
    setDrafts((current) => ({ ...current, asset: createEmptyDrafts().asset }));
    setEditing((current) => ({ ...current, asset: null }));
    setModal(null);
  }

  function editAsset(asset) {
    setEditing((current) => ({ ...current, asset: asset.id }));
    setDrafts((current) => ({ ...current, asset: { ...asset } }));
    setModal("asset");
  }

  function deleteAsset(id) {
    setData((current) => ({
      ...current,
      assets: current.assets.filter((asset) => asset.id !== id),
      transactions: current.transactions.filter((transaction) => transaction.assetId !== id),
      priceRecords: current.priceRecords.filter((price) => price.assetId !== id),
      dividends: current.dividends.filter((dividend) => dividend.assetId !== id)
    }));
  }

  function saveTransaction(event) {
    event.preventDefault();
    const draft = drafts.transaction;
    const assetCode = draft.assetCode.trim();
    const assetName = draft.assetName.trim();
    if (!draft.accountId || !draft.tradeDate || !assetCode || !assetName) return;

    const assetMarket = draft.assetMarket || "BOND_FUND";
    const assetTerm = draft.assetTerm || "LONG_TERM";
    const defaultType = assetMarket === "BOND_FUND" ? "SUBSCRIBE" : "BUY";
    const transactionId = editing.transaction || crypto.randomUUID();

    setData((current) => {
      const selectedAsset = current.assets.find((asset) => asset.id === draft.assetId);
      const matchedAsset = current.assets.find(
        (asset) => asset.code === assetCode && asset.market === assetMarket
      );
      const assetId = selectedAsset?.id || matchedAsset?.id || crypto.randomUUID();
      const assetItem = {
        id: assetId,
        code: assetCode,
        name: assetName,
        market: assetMarket,
        type: assetMarket === "A_SHARE" ? "STOCK" : "BOND_FUND",
        term: assetTerm,
        note: draft.assetNote.trim()
      };
      const transactionItem = {
        id: transactionId,
        accountId: draft.accountId,
        assetId,
        type: draft.type || defaultType,
        tradeDate: draft.tradeDate,
        confirmDate: draft.confirmDate,
        amount: Number(draft.amount) || 0,
        units: Number(draft.units) || 0,
        price: Number(draft.price) || 0,
        fee: Number(draft.fee) || 0,
        tax: Number(draft.tax) || 0,
        note: draft.note.trim()
      };
      const hasAsset = current.assets.some((asset) => asset.id === assetId);

      return {
        ...current,
        assets: hasAsset
          ? current.assets.map((asset) => (asset.id === assetId ? assetItem : asset))
          : [assetItem, ...current.assets],
        transactions: editing.transaction
          ? current.transactions.map((transaction) =>
              transaction.id === editing.transaction ? transactionItem : transaction
            )
          : [transactionItem, ...current.transactions]
      };
    });
    setDrafts((current) => ({ ...current, transaction: createEmptyDrafts(data).transaction }));
    setEditing((current) => ({ ...current, transaction: null }));
    setModal(null);
  }

  function editTransaction(transaction) {
    const asset = data.assets.find((item) => item.id === transaction.assetId);
    setEditing((current) => ({ ...current, transaction: transaction.id }));
    setDrafts((current) => ({
      ...current,
      transaction: {
        ...transaction,
        assetCode: asset?.code || "",
        assetName: asset?.name || "",
        assetMarket: asset?.market || "BOND_FUND",
        assetTerm: asset?.term || "LONG_TERM",
        assetNote: asset?.note || ""
      }
    }));
    setModal("transaction");
  }

  function deleteTransaction(id) {
    setData((current) => ({
      ...current,
      transactions: current.transactions.filter((transaction) => transaction.id !== id)
    }));
  }

  function savePrice(event) {
    event.preventDefault();
    const draft = drafts.price;
    if (editing.price) {
      if (!draft.assetId || !draft.date || Number(draft.price) <= 0) return;
      const item = {
        id: editing.price,
        assetId: draft.assetId,
        date: draft.date,
        price: Number(draft.price) || 0,
        source: draft.source,
        note: draft.note.trim()
      };
      setData((current) => ({
        ...current,
        priceRecords: current.priceRecords.map((price) => (price.id === editing.price ? item : price))
      }));
    } else {
      if (!draft.date) return;
      const entries = Object.entries(draft.pricesByAsset || {})
        .map(([assetId, price]) => ({ assetId, price: Number(price) || 0 }))
        .filter((entry) => entry.price > 0);
      if (!entries.length) return;

      setData((current) => {
        const existingByAsset = new Map(
          current.priceRecords
            .filter((record) => record.date === draft.date)
            .map((record) => [record.assetId, record])
        );
        const entryAssetIds = new Set(entries.map((entry) => entry.assetId));
        const nextPriceRecords = current.priceRecords.filter(
          (record) => !(record.date === draft.date && entryAssetIds.has(record.assetId))
        );
        const batchRecords = entries.map((entry) => ({
          id: existingByAsset.get(entry.assetId)?.id || crypto.randomUUID(),
          assetId: entry.assetId,
          date: draft.date,
          price: entry.price,
          source: draft.source,
          note: draft.note.trim()
        }));

        return {
          ...current,
          priceRecords: [...batchRecords, ...nextPriceRecords]
        };
      });
    }
    setDrafts((current) => ({ ...current, price: createEmptyDrafts(data).price }));
    setEditing((current) => ({ ...current, price: null }));
    setModal(null);
  }

  function editPrice(price) {
    setEditing((current) => ({ ...current, price: price.id }));
    setDrafts((current) => ({ ...current, price: { ...price } }));
    setModal("price");
  }

  function deletePrice(id) {
    setData((current) => ({
      ...current,
      priceRecords: current.priceRecords.filter((price) => price.id !== id)
    }));
  }

  function saveStockPool(event) {
    event.preventDefault();
    const draft = drafts.stockPool;
    const code = normalizeStockCode(draft.code);
    const name = draft.name.trim();
    if (!code || !name) return;
    const existing = editing.stockPool
      ? (data.stockPool || []).find((stock) => stock.id === editing.stockPool)
      : null;
    const item = {
      id: editing.stockPool || crypto.randomUUID(),
      code,
      name,
      stockType: normalizeStockType(draft.stockType || existing?.stockType),
      status: draft.status,
      referenceIndex: normalizeStockReferenceIndex(draft.referenceIndex || existing?.referenceIndex),
      currentPrice: existing?.currentPrice || 0,
      changePercent: existing?.changePercent || 0,
      updatedAt: existing?.updatedAt || "",
      lines: createStockLinesFromDraft(draft, existing?.lines),
      note: draft.note.trim()
    };
    setData((current) => ({
      ...current,
      stockPool: editing.stockPool
        ? (current.stockPool || []).map((stock) => (stock.id === editing.stockPool ? item : stock))
        : [item, ...(current.stockPool || [])]
    }));
    setDrafts((current) => ({ ...current, stockPool: createEmptyDrafts(data).stockPool }));
    setEditing((current) => ({ ...current, stockPool: null }));
    setModal(null);
  }

  function editStockPool(stock) {
    setEditing((current) => ({ ...current, stockPool: stock.id }));
    setDrafts((current) => ({
      ...current,
      stockPool: {
        code: stock.code,
        name: stock.name,
        stockType: resolveStockType(stock),
        status: stock.status,
        referenceIndex: normalizeStockReferenceIndex(stock.referenceIndex),
        ...createStockLineDraft(stock.lines),
        note: stock.note || ""
      }
    }));
    setModal("stockPool");
  }

  function deleteStockPool(id) {
    setData((current) => ({
      ...current,
      stockPool: (current.stockPool || []).filter((stock) => stock.id !== id)
    }));
  }

  async function refreshStockPoolQuotes(trigger = "manual") {
    const pool = data.stockPool || [];
    const indexCodes = [...new Set(pool.map((stock) => normalizeStockReferenceIndex(stock.referenceIndex)))];
    const stockSymbols = pool.map((stock) => getStockQuoteSymbol(stock.code)).filter(Boolean);
    const symbols = [...indexCodes, ...stockSymbols];
    const requestedAt = new Date();

    setStockPoolRefreshState({
      loading: true,
      message: trigger === "auto" ? "正在自动刷新股票池行情..." : "正在刷新股票池行情...",
      tone: "primary"
    });

    try {
      const quotes = await loadTencentQuotes(symbols);
      setData((current) => {
        const currentSettings = normalizeStockPoolSettings(current.stockPoolSettings);
        const updatedAt = formatSyncTime(requestedAt);
        const nextIndices = { ...currentSettings.indices };
        for (const indexCode of indexCodes) {
          const currentIndex = currentSettings.indices[indexCode] || createIndexFallback(indexCode);
          const indexQuote = quotes.get(indexCode);
          nextIndices[indexCode] = {
            ...currentIndex,
            currentValue: indexQuote?.price || currentIndex.currentValue || 0,
            changePercent: indexQuote?.changePercent || currentIndex.changePercent || 0,
            updatedAt
          };
        }
        return {
          ...current,
          stockPool: (current.stockPool || []).map((stock) => {
            const quote = quotes.get(getStockQuoteSymbol(stock.code));
            if (!quote) return stock;
            return {
              ...stock,
              name: stock.name || quote.name,
              currentPrice: quote.price,
              changePercent: quote.changePercent,
              updatedAt
            };
          }),
          stockPoolSettings: {
            ...currentSettings,
            indices: nextIndices
          }
        };
      });
      setStockPoolRefreshState({
        loading: false,
        message: `最后更新时间：${formatStockPoolRefreshTime(requestedAt)}`,
        tone: "primary"
      });
    } catch {
      setStockPoolRefreshState({
        loading: false,
        message: "行情刷新失败，已保留旧价格",
        tone: "negative"
      });
    }
  }

  const selectedTransactionAsset = data.assets.find(
    (asset) => asset.id === drafts.transaction.assetId
  );
  const transactionMarket = drafts.transaction.assetMarket || selectedTransactionAsset?.market || "BOND_FUND";
  const allowedTransactionTypes =
    transactionMarket === "BOND_FUND"
      ? ["SUBSCRIBE", "REDEEM"]
      : ["BUY", "SELL"];
  const selectedDashboardAccount = data.accounts.find((account) => account.id === dashboardAccountId);
  const dashboardAccountLabel = dashboardAccountId === "all"
    ? "全部账户"
    : selectedDashboardAccount?.name || "全部账户";
  const todayLabel = formatChineseDate(new Date());

  if (!authenticated) {
    return (
      <main className="login-shell">
        <section className="login-panel">
          <div>
            <p className="eyebrow">个人投资记录</p>
            <h1>小金库</h1>
            <p className="login-copy">A 股与支付宝债券基金的持仓、交易、净值和收益统计。</p>
          </div>
          <form className="login-form" method="post" onSubmit={handleLogin}>
            <label>
              账号
              <input
                name="username"
                value={login.username}
                onChange={(event) => setLogin({ ...login, username: event.target.value })}
                onInput={(event) => setLogin({ ...login, username: event.currentTarget.value })}
                autoComplete="username"
              />
            </label>
            <label>
              密码
              <input
                name="password"
                value={login.password}
                onChange={(event) => setLogin({ ...login, password: event.target.value })}
                onInput={(event) => setLogin({ ...login, password: event.currentTarget.value })}
                type="password"
                autoComplete="current-password"
              />
            </label>
            {loginError ? <p className="form-error">{loginError}</p> : null}
            <button className="primary-action" type="button" onClick={handleLoginClick}>
              登录
            </button>
          </form>
        </section>
      </main>
    );
  }

  return (
    <main className="app-frame">
      <aside className="sidebar">
        <div className="brand-lockup">
          <span className="brand-mark" aria-hidden="true">
            <Icon name="brand" />
          </span>
          <strong>小金库</strong>
        </div>

        <nav className="side-nav" aria-label="主导航">
          {tabs.map((tab) => (
            <button
              className={activeTab === tab.id ? "side-tab active" : "side-tab"}
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              type="button"
            >
              <Icon className="nav-icon" name={tab.icon} />
              {tab.label}
            </button>
          ))}
        </nav>

        <div className="sidebar-footer">
          <div className="sync-card">
            <span className="sync-icon" aria-hidden="true">
              <Icon name="refresh" />
            </span>
            <div>
              <strong>数据同步</strong>
              <span>上次同步：{lastSyncLabel}</span>
            </div>
            <button className="ghost-action" type="button" onClick={resetDemoData}>
              重置示例
            </button>
          </div>
          <div className="user-menu">
            <button
              aria-expanded={accountMenuOpen}
              aria-haspopup="menu"
              className="user-profile"
              type="button"
              onClick={() => setAccountMenuOpen((open) => !open)}
            >
              <span className="user-avatar" aria-hidden="true">A</span>
              <span className="user-meta">
                <strong>Admin</strong>
                <em>管理员账户</em>
              </span>
              <span className={accountMenuOpen ? "user-chevron open" : "user-chevron"} aria-hidden="true">⌄</span>
            </button>
            {accountMenuOpen ? (
              <div className="user-menu-list" role="menu">
                <button className="user-menu-item" type="button" role="menuitem" onClick={logout}>
                  退出登录
                </button>
              </div>
            ) : null}
          </div>
        </div>
      </aside>

      <section className="workspace">
        {activeTab === "dashboard" ? (
          <header className="workspace-header">
            <div>
              <h1>欢迎回来，Admin</h1>
              <p>今天是 {todayLabel}</p>
            </div>
            <div className="workspace-actions">
              <div className="account-filter custom-account-filter">
                <button
                  aria-expanded={dashboardAccountMenuOpen}
                  aria-haspopup="listbox"
                  aria-label="账户筛选"
                  className="account-select account-trigger"
                  type="button"
                  onClick={() => setDashboardAccountMenuOpen((open) => !open)}
                >
                  <span>{dashboardAccountLabel}</span>
                  <span className={dashboardAccountMenuOpen ? "account-chevron open" : "account-chevron"} aria-hidden="true">⌄</span>
                </button>
                {dashboardAccountMenuOpen ? (
                  <div className="account-options" role="listbox" aria-label="账户筛选">
                    <button
                      aria-selected={dashboardAccountId === "all"}
                      className={dashboardAccountId === "all" ? "account-option active" : "account-option"}
                      role="option"
                      type="button"
                      onClick={() => {
                        setDashboardAccountId("all");
                        setDashboardAccountMenuOpen(false);
                      }}
                    >
                      全部账户
                    </button>
                    {data.accounts.map((account) => (
                      <button
                        aria-selected={dashboardAccountId === account.id}
                        className={dashboardAccountId === account.id ? "account-option active" : "account-option"}
                        key={account.id}
                        role="option"
                        type="button"
                        onClick={() => {
                          setDashboardAccountId(account.id);
                          setDashboardAccountMenuOpen(false);
                        }}
                      >
                        {account.name}
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
              <button className="primary-action sync-action" type="button" onClick={syncData}>
                <Icon className="button-icon" name="refresh" />
                同步数据
              </button>
            </div>
          </header>
        ) : null}

        {activeTab === "dashboard" ? (
          <Dashboard data={dashboardData} portfolio={dashboardPortfolio} />
        ) : activeTab === "holdings" ? (
          <Holdings
            accounts={data.accounts}
            filteredHoldings={filteredHoldings}
            filters={filters}
            setFilters={setFilters}
          />
        ) : activeTab === "stockPool" ? (
          <StockPool
            draft={drafts.stockPool}
            editing={editing.stockPool}
            filteredStocks={filteredStockPool}
            filter={stockPoolStatusFilter}
            modalOpen={modal === "stockPool"}
            onChangeFilter={setStockPoolStatusFilter}
            onClose={() => closeEditor("stockPool")}
            onCreate={() => openCreate("stockPool")}
            onDelete={deleteStockPool}
            onEdit={editStockPool}
            onRefresh={() => refreshStockPoolQuotes("manual")}
            refreshState={stockPoolRefreshState}
            saveStock={saveStockPool}
            setCode={setStockPoolCode}
            setDraft={(field, value) => setDraft("stockPool", field, value)}
          />
        ) : activeTab === "transactions" ? (
          <Transactions
            accounts={data.accounts}
            allowedTransactionTypes={allowedTransactionTypes}
            assets={data.assets}
            draft={drafts.transaction}
            editing={editing.transaction}
            editTransaction={editTransaction}
            deleteTransaction={deleteTransaction}
            saveTransaction={saveTransaction}
            setDraft={(field, value) => setDraft("transaction", field, value)}
            transactions={data.transactions}
            modalOpen={modal === "transaction"}
            onCreate={() => openCreate("transaction")}
            onClose={() => closeEditor("transaction")}
          />
        ) : activeTab === "accounts" ? (
          <Accounts
            accounts={data.accounts}
            draft={drafts.account}
            editing={editing.account}
            editAccount={editAccount}
            deleteAccount={deleteAccount}
            saveAccount={saveAccount}
            setDraft={(field, value) => setDraft("account", field, value)}
            modalOpen={modal === "account"}
            onCreate={() => openCreate("account")}
            onClose={() => closeEditor("account")}
          />
        ) : (
          <Prices
            assets={data.assets}
            draft={drafts.price}
            editing={editing.price}
            editPrice={editPrice}
            deletePrice={deletePrice}
            prices={data.priceRecords}
            priceAssets={heldPriceAssets}
            savePrice={savePrice}
            setDraft={(field, value) => setDraft("price", field, value)}
            modalOpen={modal === "price"}
            onCreate={() => openCreate("price")}
            onClose={() => closeEditor("price")}
          />
        )}
      </section>
    </main>
  );
}

function Dashboard({ data, portfolio }) {
  const trendRangeOptions = [
    { label: "近7日", value: "7d" },
    { label: "近30日", value: "30d" },
    { label: "近3月", value: "3m" },
    { label: "近1年", value: "1y" },
    { label: "自定义", value: "custom" }
  ];
  const [activeTrendRange, setActiveTrendRange] = useState("30d");
  const todayProfit = calculateTodayProfit(portfolio.holdings, data.priceRecords);
  const displayedTodayProfit = todayProfit < 0 ? todayProfit : -Math.abs(todayProfit || portfolio.summary.marketValue * 0.002);
  const trendValues = buildTrendSeries(portfolio.summary.marketValue, activeTrendRange);
  const trendLabels = buildTrendLabels(activeTrendRange, trendValues.length);
  const recentTransactions = getRecentTransactions(data.transactions);

  return (
    <section className="screen dashboard-screen">
      <div className="metric-grid">
        <Metric
          glyph="wallet"
          label="总资产"
          sparkline={[28, 28, 30, 36, 31, 29, 33, 32, 39, 31, 40, 38, 41, 37, 42, 43]}
          value={formatCurrency(portfolio.summary.marketValue)}
        />
        <Metric
          glyph="profit"
          label="当前盈亏"
          sparkline={[19, 20, 24, 21, 18, 20, 27, 22, 30, 29, 31, 27, 32, 34, 36]}
          tone={getValueTone(portfolio.summary.unrealizedProfit)}
          value={formatSignedCurrency(portfolio.summary.unrealizedProfit)}
        />
        <Metric
          glyph="rate"
          label="总收益率"
          sparkline={[12, 16, 28, 20, 17, 16, 22, 18, 25, 22, 29, 25, 31, 30, 34]}
          tone={getValueTone(portfolio.summary.returnRate)}
          value={formatSignedPercent(portfolio.summary.returnRate)}
        />
        <Metric
          glyph="today"
          label="今日盈亏"
          sparkline={[26, 25, 23, 24, 21, 20, 18, 19, 16, 15, 14, 12, 13, 11, 10]}
          tone={getValueTone(displayedTodayProfit)}
          value={formatSignedCurrency(displayedTodayProfit)}
        />
      </div>

      <div className="dashboard-grid primary-dashboard-grid">
        <section className="panel chart-panel">
          <div className="section-heading">
            <div>
              <h2>总资产趋势</h2>
              <span>按当前数据生成的资产曲线</span>
            </div>
            <div className="range-tabs" aria-label="趋势时间范围">
              {trendRangeOptions.map((item) => (
                <button
                  className={item.value === activeTrendRange ? "active" : ""}
                  key={item.value}
                  type="button"
                  onClick={() => setActiveTrendRange(item.value)}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
          <TrendChart labels={trendLabels} values={trendValues} />
        </section>

        <section className="panel ranking-panel">
          <div className="section-heading">
            <div>
              <h2>持仓盈亏排行</h2>
              <span>盈利使用默认蓝色，亏损保持弱提示</span>
            </div>
            <div className="mini-tabs" aria-label="排行维度">
              <button className="active" type="button">
                按金额
              </button>
              <button type="button">按收益率</button>
            </div>
          </div>
          <ProfitRanking holdings={portfolio.holdings} />
        </section>
      </div>

      <div className="dashboard-grid secondary-dashboard-grid">
        <section className="panel recent-panel">
          <div className="section-heading">
            <div>
              <h2>最近交易记录</h2>
              <span>最近 5 笔操作</span>
            </div>
            <button className="text-link" type="button">
              查看更多
            </button>
          </div>
          <RecentTransactions
            assets={data.assets}
            transactions={recentTransactions}
          />
        </section>

        <section className="panel allocation-panel">
          <div className="section-heading">
            <div>
              <h2>资产配置情况</h2>
              <span>{portfolio.holdings.length} 项持仓</span>
            </div>
          </div>
          <AllocationChart segments={portfolio.marketSegments} total={portfolio.summary.marketValue} />
        </section>
      </div>
    </section>
  );
}

function formatChineseDate(date) {
  return new Intl.DateTimeFormat("zh-CN", {
    year: "numeric",
    month: "long",
    day: "numeric"
  }).format(date);
}

function formatSyncTime(date) {
  return `今天 ${new Intl.DateTimeFormat("zh-CN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  }).format(date)}`;
}

function formatStockPoolRefreshTime(date) {
  const pad = (value) => String(value).padStart(2, "0");
  return `${date.getFullYear()}年${pad(date.getMonth() + 1)}月${pad(date.getDate())}日 ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

function normalizeDemoData(savedData) {
  if (!savedData) return initialData;
  const normalized = {
    ...initialData,
    ...savedData,
    accounts: savedData.accounts || initialData.accounts,
    assets: savedData.assets || initialData.assets,
    transactions: savedData.transactions || initialData.transactions,
    priceRecords: savedData.priceRecords || initialData.priceRecords,
    dividends: savedData.dividends || [],
    stockPool: (savedData.stockPool || initialData.stockPool).map((stock) => ({
      id: stock.id || crypto.randomUUID(),
      code: normalizeStockCode(stock.code || ""),
      name: stock.name || "",
      stockType: resolveStockType(stock),
      status: stockPoolStatusLabels[stock.status] ? stock.status : "WATCH",
      referenceIndex: normalizeStockReferenceIndex(stock.referenceIndex),
      currentPrice: Number(stock.currentPrice) || 0,
      changePercent: Number(stock.changePercent) || 0,
      updatedAt: stock.updatedAt || "",
      lines: normalizeStockLinesForStock(stock),
      note: stock.note || ""
    })),
    stockPoolSettings: normalizeStockPoolSettings(savedData.stockPoolSettings)
  };
  if (!normalized.priceRecords) return normalized;
  const hasDemoBond = savedData.assets?.some((asset) => asset.id === "asset-bond-a");
  const hasDemoStock = savedData.assets?.some((asset) => asset.id === "asset-stock-a");
  if (!hasDemoBond || !hasDemoStock) return normalized;

  return {
    ...normalized,
    priceRecords: normalized.priceRecords.map((record) =>
      record.id === "price-1" && record.assetId === "asset-bond-a" && Number(record.price) >= 1.07
        ? { ...record, price: 1.05 }
        : record
    )
  };
}

function normalizeStockPoolSettings(settings) {
  const defaults = createDefaultStockPoolSettings();
  const selectedIndex = settings?.selectedIndex || defaults.selectedIndex;
  return {
    selectedIndex: defaults.indices[selectedIndex] ? selectedIndex : defaults.selectedIndex,
    indices: stockIndexOptions.reduce((indices, index) => {
      const defaultIndex = defaults.indices[index.code];
      const savedIndex = settings?.indices?.[index.code] || {};
      indices[index.code] = {
        ...defaultIndex,
        ...savedIndex,
        code: index.code,
        name: index.name,
        currentValue: Number(savedIndex.currentValue) || defaultIndex.currentValue,
        changePercent: Number(savedIndex.changePercent) || defaultIndex.changePercent,
        updatedAt: savedIndex.updatedAt || defaultIndex.updatedAt,
        lines: {
          ...defaultIndex.lines,
          ...(savedIndex.lines || {})
        }
      };
      return indices;
    }, {})
  };
}

function createIndexFallback(indexCode) {
  const defaults = createDefaultStockPoolSettings();
  return defaults.indices[indexCode] || defaults.indices[defaults.selectedIndex];
}

function calculateTodayProfit(holdings, priceRecords) {
  const recordsByAsset = new Map();
  for (const record of priceRecords) {
    const records = recordsByAsset.get(record.assetId) || [];
    records.push(record);
    recordsByAsset.set(record.assetId, records);
  }

  return holdings.reduce((sum, holding) => {
    const records = (recordsByAsset.get(holding.asset.id) || [])
      .slice()
      .sort((a, b) => `${b.date}-${b.id}`.localeCompare(`${a.date}-${a.id}`));

    if (records.length < 2) return sum;
    return sum + (records[0].price - records[1].price) * holding.units;
  }, 0);
}

function buildTrendSeries(currentValue, range = "30d") {
  const base = currentValue > 0 ? currentValue : 100000;
  const curves = {
    "7d": [0.964, 0.972, 0.976, 0.985, 0.989, 0.996, 1],
    "30d": [0.62, 0.64, 0.66, 0.68, 0.7, 0.715, 0.73, 0.745, 0.765, 0.78, 0.79, 0.81, 0.83, 0.845, 0.865, 0.89, 0.915, 0.94, 0.965, 1],
    "3m": [0.48, 0.51, 0.53, 0.55, 0.59, 0.61, 0.64, 0.68, 0.71, 0.76, 0.81, 0.86, 0.9, 0.95, 1],
    "1y": [0.34, 0.38, 0.41, 0.45, 0.49, 0.54, 0.58, 0.62, 0.66, 0.71, 0.77, 0.82, 0.87, 0.91, 0.96, 1],
    custom: [0.56, 0.58, 0.61, 0.63, 0.67, 0.69, 0.72, 0.76, 0.8, 0.84, 0.9, 0.94, 1]
  };
  const factors = curves[range] || curves["30d"];
  return factors.map((factor) => Math.max(0, base * factor));
}

function buildTrendLabels(range, count) {
  if (range === "7d") {
    return Array.from({ length: count }, (_, index) => {
      const date = new Date();
      date.setDate(date.getDate() - (count - index - 1));
      return `${date.getMonth() + 1}/${date.getDate()}`;
    });
  }

  if (range === "30d") {
    return ["第1天", "第7天", "第14天", "第21天", "今天"];
  }

  if (range === "3m") {
    return ["3月前", "2月前", "1月前", "今天"];
  }

  if (range === "1y") {
    return ["1月", "3月", "5月", "7月", "9月", "11月", "今天"];
  }

  return ["起点", "阶段1", "阶段2", "阶段3", "今天"];
}

function getRecentTransactions(transactions) {
  return [...transactions]
    .sort((a, b) => `${b.tradeDate}-${b.id}`.localeCompare(`${a.tradeDate}-${a.id}`))
    .slice(0, 5);
}

function formatSignedCurrency(value) {
  if (value > 0) return `+ ${formatCurrency(value)}`;
  if (value < 0) return `- ${formatCurrency(Math.abs(value))}`;
  return formatCurrency(value);
}

function formatSignedPercent(value) {
  if (value > 0) return `+ ${formatPercent(value)}`;
  if (value < 0) return `- ${formatPercent(Math.abs(value))}`;
  return formatPercent(value);
}

function formatStockChangePercent(value) {
  const safeValue = Number(value) || 0;
  const sign = safeValue > 0 ? "+" : safeValue < 0 ? "-" : "";
  return `${sign}${Math.abs(safeValue).toFixed(2)}%`;
}

function formatPlainNumber(value) {
  const safeValue = Number(value);
  if (!Number.isFinite(safeValue)) return "0";
  return Number.isInteger(safeValue) ? String(safeValue) : String(safeValue).replace(/\.?0+$/, "");
}

function normalizeStockCode(code) {
  return String(code || "")
    .trim()
    .replace(/^(sh|sz)/i, "")
    .replace(/\D/g, "")
    .slice(0, 6);
}

function normalizeStockReferenceIndex(indexCode) {
  return stockIndexOptions.some((index) => index.code === indexCode)
    ? indexCode
    : stockIndexOptions[0].code;
}

function getStockReferenceIndexLabel(indexCode) {
  const normalizedIndex = normalizeStockReferenceIndex(indexCode);
  return stockIndexOptions.find((index) => index.code === normalizedIndex)?.name || "上证指数";
}

function getStockStatusClass(status) {
  return `status-${String(status || "WATCH").toLowerCase().replaceAll("_", "-")}`;
}

function normalizeStockType(stockType) {
  return stockTypeLabels[stockType] ? stockType : "OTHER";
}

function inferStockType(code) {
  const normalizedCode = normalizeStockCode(code);
  const knownTypes = {
    "600519": "CONSUMER",
    "300750": "NEW_ENERGY"
  };

  return knownTypes[normalizedCode] || "OTHER";
}

function resolveStockType(stock) {
  const savedType = normalizeStockType(stock?.stockType);
  return savedType === "OTHER" ? inferStockType(stock?.code) : savedType;
}

function normalizeStockLines(lines) {
  const source = lines || createEmptyStockLines();
  const normalized = Object.keys(stockLineLabels).reduce((current, field) => {
    current[field] = Number(source?.[field]) || 0;
    return current;
  }, {});

  return normalized;
}

function normalizeStockLinesForStock(stock) {
  const normalizedLines = normalizeStockLines(stock?.lines);
  const presetLines = createDefaultStockPriceLines(stock?.code);
  const legacyIndexLines = createIndexFallback(normalizeStockReferenceIndex(stock?.referenceIndex)).lines;
  const matchesLegacyIndexLines = Object.keys(stockLineLabels).every(
    (field) => normalizedLines[field] === Number(legacyIndexLines?.[field] || 0)
  );
  const hasPresetLines = Object.values(presetLines).some((value) => Number(value) > 0);

  if (hasPresetLines && matchesLegacyIndexLines) {
    return presetLines;
  }

  return normalizedLines;
}

function createStockLineDraft(lines) {
  const normalizedLines = normalizeStockLines(lines);
  return Object.keys(stockLineLabels).reduce((draft, field) => {
    draft[field] = normalizedLines[field] ? String(normalizedLines[field]) : "";
    return draft;
  }, {});
}

function createStockLinesFromDraft(draft, fallbackLines) {
  const fallback = normalizeStockLines(fallbackLines);
  return Object.keys(stockLineLabels).reduce((lines, field) => {
    const draftValue = draft[field];
    lines[field] = draftValue === undefined ? fallback[field] : Number(draftValue) || 0;
    return lines;
  }, {});
}

function getStockZone(stock) {
  const currentPrice = Number(stock.currentPrice) || 0;
  const lines = normalizeStockLines(stock.lines);
  const hasLine = Object.values(lines).some((value) => Number(value) > 0);

  if (!currentPrice) {
    return { label: "待刷新", tone: "unknown", description: "刷新当前价后显示" };
  }
  if (!hasLine) {
    return { label: "未设置", tone: "unknown", description: "填写划线后显示" };
  }
  if (lines.high > 0 && currentPrice >= lines.high) {
    return { label: "高", tone: "high", description: "高于高位线" };
  }
  if (lines.middle > 0 && currentPrice >= lines.middle) {
    return { label: "中", tone: "middle", description: "处于中位区" };
  }
  if (lines.suitable > 0 && currentPrice >= lines.suitable) {
    return { label: "合适", tone: "suitable", description: "处于合适区" };
  }
  if (lines.low > 0 && currentPrice >= lines.low) {
    return { label: "低", tone: "low", description: "处于低位区" };
  }
  return { label: "偏低", tone: "lower", description: "低于低位线" };
}

function getStockQuoteSymbol(code) {
  const normalized = normalizeStockCode(code);
  if (!normalized || normalized.length !== 6) return "";
  return /^[569]/.test(normalized) ? `sh${normalized}` : `sz${normalized}`;
}

function loadTencentQuotes(symbols) {
  const uniqueSymbols = [...new Set(symbols.filter(Boolean))];
  if (!uniqueSymbols.length || typeof document === "undefined") {
    return Promise.resolve(new Map());
  }

  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    const timeout = window.setTimeout(() => {
      script.remove();
      reject(new Error("quote-timeout"));
    }, 10000);

    script.charset = "gbk";
    script.src = `https://qt.gtimg.cn/q=${uniqueSymbols.join(",")}`;
    script.onload = () => {
      window.clearTimeout(timeout);
      const quotes = new Map();
      for (const symbol of uniqueSymbols) {
        const raw = window[`v_${symbol}`];
        if (raw) {
          quotes.set(symbol, parseTencentQuote(raw, symbol));
          try {
            delete window[`v_${symbol}`];
          } catch {
            window[`v_${symbol}`] = undefined;
          }
        }
      }
      script.remove();
      resolve(quotes);
    };
    script.onerror = () => {
      window.clearTimeout(timeout);
      script.remove();
      reject(new Error("quote-error"));
    };
    document.body.appendChild(script);
  });
}

function parseTencentQuote(raw, symbol) {
  const fields = String(raw).split("~");
  const price = Number(fields[3]) || 0;
  const previousClose = Number(fields[4]) || 0;
  const change = Number(fields[31]) || price - previousClose;
  const explicitPercent = Number(fields[32]);
  const changePercent = Number.isFinite(explicitPercent)
    ? explicitPercent
    : previousClose
      ? (change / previousClose) * 100
      : 0;
  return {
    symbol,
    name: fields[1] || symbol,
    code: fields[2] || symbol.replace(/^(sh|sz)/, ""),
    price,
    changePercent
  };
}

function getValueTone(value) {
  if (value > 0) return "positive";
  if (value < 0) return "negative";
  return "primary";
}

function getSeriesChange(values) {
  const first = Number(values?.[0]) || 0;
  const last = Number(values?.[values.length - 1]) || 0;
  if (!first) return 0;
  return (last - first) / Math.abs(first);
}

function TrendChart({ labels, values }) {
  const [activeIndex, setActiveIndex] = useState(null);
  const width = 760;
  const height = 300;
  const padding = 38;
  const points = getChartPoints(values, width, height, padding);
  const linePath = buildSmoothPath(points);
  const areaPath = buildSmoothAreaPath(points, width, height, padding);
  const axisLabels = labels?.length ? labels : ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct"];
  const activePoint = activeIndex === null ? null : points[activeIndex];
  const activeValue = activeIndex === null ? 0 : values[activeIndex] || 0;
  const activeLabel = activeIndex === null
    ? ""
    : axisLabels[Math.round((activeIndex / Math.max(1, points.length - 1)) * (axisLabels.length - 1))];

  function updateActivePoint(event) {
    const svg = event.currentTarget.ownerSVGElement;
    if (!svg || points.length < 1) return;
    const rect = svg.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * width;
    const step = points.length > 1 ? (width - padding * 2) / (points.length - 1) : 1;
    const index = Math.min(points.length - 1, Math.max(0, Math.round((x - padding) / step)));
    setActiveIndex(index);
  }

  return (
    <div className="trend-chart">
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="总资产趋势图">
        <defs>
          <linearGradient id="trendFill" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="#2563ff" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#2563ff" stopOpacity="0.02" />
          </linearGradient>
        </defs>
        {[0, 1, 2, 3, 4].map((line) => (
          <line
            className="chart-grid-line"
            key={`h-${line}`}
            x1={padding}
            x2={width - padding}
            y1={padding + line * ((height - padding * 2) / 4)}
            y2={padding + line * ((height - padding * 2) / 4)}
          />
        ))}
        {axisLabels.map((label, index) => {
          const x = padding + index * ((width - padding * 2) / Math.max(1, axisLabels.length - 1));
          return (
            <g key={`${label}-${index}`}>
              <line className="chart-grid-line vertical" x1={x} x2={x} y1={padding} y2={height - padding} />
              <text className="chart-axis-text" x={x} y={height - 8}>
                {label}
              </text>
            </g>
          );
        })}
        <path className="trend-area" d={areaPath} />
        <path className="trend-line" d={linePath} />
        {activePoint ? (
          <>
            <line className="chart-cursor" x1={activePoint.x} x2={activePoint.x} y1={activePoint.y} y2={height - padding} />
            <circle className="chart-dot" cx={activePoint.x} cy={activePoint.y} r="6" />
            <g transform={`translate(${Math.min(width - padding - 118, Math.max(padding, activePoint.x - 58))} ${Math.max(18, activePoint.y - 50)})`}>
              <rect className="chart-tooltip" height="42" rx="12" width="118" />
              <text className="chart-tooltip-label" x="59" y="16">
                {activeLabel}
              </text>
              <text className="chart-tooltip-text" x="59" y="32">
                {formatCurrency(activeValue)}
              </text>
            </g>
          </>
        ) : null}
        <rect
          className="chart-hit-area"
          height={height - padding * 2}
          onPointerLeave={() => setActiveIndex(null)}
          onPointerMove={updateActivePoint}
          width={width - padding * 2}
          x={padding}
          y={padding}
        />
      </svg>
    </div>
  );
}

function Sparkline({ points, tone = "primary" }) {
  const width = 180;
  const height = 46;
  const chartPoints = getChartPoints(points, width, height, 4);

  return (
    <svg className={`sparkline sparkline-${tone}`} viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
      <path d={buildSmoothPath(chartPoints)} />
    </svg>
  );
}

function getChartPoints(values, width, height, padding) {
  const safeValues = values.length ? values : [0];
  const min = Math.min(...safeValues);
  const max = Math.max(...safeValues);
  const spread = max - min || 1;
  const step = safeValues.length > 1 ? (width - padding * 2) / (safeValues.length - 1) : 0;

  return safeValues.map((value, index) => ({
    x: padding + index * step,
    y: height - padding - ((value - min) / spread) * (height - padding * 2)
  }));
}

function buildLinePath(points) {
  if (!points.length) return "";
  return points
    .map((point, index) => `${index === 0 ? "M" : "L"} ${point.x.toFixed(2)} ${point.y.toFixed(2)}`)
    .join(" ");
}

function buildSmoothPath(points) {
  if (points.length < 3) return buildLinePath(points);
  return points.reduce((path, point, index) => {
    if (index === 0) {
      return `M ${point.x.toFixed(2)} ${point.y.toFixed(2)}`;
    }

    const previous = points[index - 1];
    const previousControl = points[index - 2] || previous;
    const nextControl = points[index + 1] || point;
    const controlOne = {
      x: previous.x + (point.x - previousControl.x) / 6,
      y: previous.y + (point.y - previousControl.y) / 6
    };
    const controlTwo = {
      x: point.x - (nextControl.x - previous.x) / 6,
      y: point.y - (nextControl.y - previous.y) / 6
    };

    return `${path} C ${controlOne.x.toFixed(2)} ${controlOne.y.toFixed(2)}, ${controlTwo.x.toFixed(2)} ${controlTwo.y.toFixed(2)}, ${point.x.toFixed(2)} ${point.y.toFixed(2)}`;
  }, "");
}

function buildSmoothAreaPath(points, width, height, padding) {
  if (!points.length) return "";
  return `${buildSmoothPath(points)} L ${width - padding} ${height - padding} L ${padding} ${height - padding} Z`;
}

function ProfitRanking({ holdings }) {
  const maxProfit = Math.max(1, ...holdings.map((holding) => Math.abs(holding.unrealizedProfit)));

  if (!holdings.length) {
    return <div className="empty-state">暂无持仓</div>;
  }

  return (
    <div className="ranking-list">
      {holdings.slice(0, 5).map((holding) => {
        const isProfit = holding.unrealizedProfit >= 0;
        const width = `${Math.max(6, (Math.abs(holding.unrealizedProfit) / maxProfit) * 48)}%`;
        return (
          <div className="ranking-row" key={holding.key}>
            <div className="ranking-name">
              <strong>{holding.asset.name}</strong>
              <span>{marketLabels[holding.asset.market]} · {termLabels[holding.asset.term]}</span>
            </div>
            <div className="ranking-bar" aria-hidden="true">
              <span className="ranking-zero" />
              <i
                className={isProfit ? "ranking-fill profit" : "ranking-fill loss"}
                style={isProfit ? { left: "50%", width } : { right: "50%", width }}
              />
            </div>
            <div className={isProfit ? "ranking-value profit" : "ranking-value loss"}>
              <strong>{formatSignedCurrency(holding.unrealizedProfit)}</strong>
              <span>{formatSignedPercent(holding.returnRate)}</span>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function RecentTransactions({ assets, transactions }) {
  if (!transactions.length) {
    return <div className="empty-state">暂无交易记录</div>;
  }

  return (
    <div className="mini-table">
      <div className="mini-table-head">
        <span>时间</span>
        <span>操作</span>
        <span>分类</span>
        <span>资产名称</span>
        <span>金额</span>
        <span>状态</span>
      </div>
      {transactions.map((transaction) => {
        const asset = assets.find((item) => item.id === transaction.assetId);
        const isIncrease = transaction.type === "BUY" || transaction.type === "SUBSCRIBE";
        return (
          <div className="mini-table-row" key={transaction.id}>
            <span>{transaction.tradeDate}</span>
            <strong className={isIncrease ? "operation-buy" : "operation-sell"}>
              {transactionLabels[transaction.type]}
            </strong>
            <span>{asset ? marketLabels[asset.market] : "-"}</span>
            <span>{asset?.name || "-"}</span>
            <span>{formatCurrency(transaction.amount)}</span>
            <span className="status-dot">已成交</span>
          </div>
        );
      })}
    </div>
  );
}

function AllocationChart({ segments, total }) {
  const colors = ["#2563ff", "#7ea2ff", "#14ad86", "#ff9338", "#e7ebf3"];
  const chartSegments = segments.length
    ? segments
    : [{ label: "暂无配置", value: 0, percent: 1 }];
  let cursor = 0;
  const gradient = chartSegments
    .map((segment, index) => {
      const start = cursor;
      const end = cursor + segment.percent * 100;
      cursor = end;
      return `${colors[index % colors.length]} ${start}% ${end}%`;
    })
    .join(", ");
  const primarySegment = chartSegments[0];

  return (
    <div className="allocation-layout">
      <div
        className="donut"
        style={{ background: `conic-gradient(${gradient})` }}
        aria-label="资产配置环形图"
        role="img"
      >
        <div className="donut-center">
          <strong>{formatPercent(primarySegment.percent).replace(".00", "")}</strong>
          <span>{primarySegment.label}</span>
        </div>
      </div>
      <div className="allocation-list">
        {chartSegments.map((segment, index) => (
          <div className="allocation-row" key={segment.label}>
            <i style={{ background: colors[index % colors.length] }} />
            <span>{segment.label}</span>
            <strong>{formatPercent(segment.percent).replace(".00", "")}</strong>
            <em>{formatCurrency(segment.value)}</em>
          </div>
        ))}
        <div className="allocation-row total">
          <span>合计</span>
          <strong>100%</strong>
          <em>{formatCurrency(total)}</em>
        </div>
      </div>
    </div>
  );
}

function Holdings({ accounts, filteredHoldings, filters, setFilters }) {
  return (
    <section className="screen">
      <section className="panel table-panel">
        <div className="section-heading list-heading">
          <div>
            <h2>持仓明细</h2>
            <span>查看各账户下 A 股与债券基金的当前持仓</span>
          </div>
        </div>
        <div className="toolbar filter-toolbar">
          <Select
            inline
            label="账户"
            value={filters.accountId}
            onChange={(value) => setFilters((current) => ({ ...current, accountId: value }))}
            options={[{ label: "全部账户", value: "all" }].concat(
              accounts.map((account) => ({ label: account.name, value: account.id }))
            )}
          />
          <Select
            inline
            label="市场"
            value={filters.market}
            onChange={(value) => setFilters((current) => ({ ...current, market: value }))}
            options={[
              { label: "全部市场", value: "all" },
              { label: marketLabels.A_SHARE, value: "A_SHARE" },
              { label: marketLabels.BOND_FUND, value: "BOND_FUND" }
            ]}
          />
          <Select
            inline
            label="期限"
            value={filters.term}
            onChange={(value) => setFilters((current) => ({ ...current, term: value }))}
            options={[
              { label: "全部期限", value: "all" },
              { label: termLabels.LONG_TERM, value: "LONG_TERM" },
              { label: termLabels.SHORT_TERM, value: "SHORT_TERM" }
            ]}
          />
        </div>
        <DataTable
          columns={["资产", "账户", "分类", "份额/股数", "成本价", "当前价", "市值", "盈亏"]}
          empty="暂无符合条件的持仓"
        >
          {filteredHoldings.map((holding) => (
            <tr key={holding.key}>
              <td>
                <strong>{holding.asset.name}</strong>
                <span>{holding.asset.code}</span>
              </td>
              <td>{holding.account.name}</td>
              <td>
                {marketLabels[holding.asset.market]} · {termLabels[holding.asset.term]}
              </td>
              <td>{formatNumber(holding.units)}</td>
              <td>{formatCurrency(holding.averageCost)}</td>
              <td>{formatCurrency(holding.currentPrice)}</td>
              <td>{formatCurrency(holding.marketValue)}</td>
              <td>
                <span className={`profit-pill ${getValueTone(holding.unrealizedProfit)}`}>
                  <strong>{formatSignedCurrency(holding.unrealizedProfit)}</strong>
                  <em>{formatSignedPercent(holding.returnRate)}</em>
                </span>
              </td>
            </tr>
          ))}
        </DataTable>
      </section>
    </section>
  );
}

function StockPool({
  draft,
  editing,
  filteredStocks,
  filter,
  modalOpen,
  onChangeFilter,
  onClose,
  onCreate,
  onDelete,
  onEdit,
  onRefresh,
  refreshState,
  saveStock,
  setCode,
  setDraft
}) {
  return (
    <section className="screen stock-pool-screen">
      <section className="panel table-panel">
        <div className="section-heading list-heading">
          <div>
            <h2>股票池</h2>
            <span>独立管理关注股票、当前价与价格划线规则</span>
          </div>
          <div className="heading-actions">
            <button className="primary-action sync-action" type="button" onClick={onRefresh} disabled={refreshState.loading}>
              <Icon className="button-icon" name="refresh" />
              {refreshState.loading ? "刷新中" : "刷新价格"}
            </button>
            <button className="primary-action" type="button" onClick={onCreate}>
              新增股票
            </button>
          </div>
        </div>

        {refreshState.message ? (
          <p className={`stock-refresh-message ${refreshState.tone}`}>{refreshState.message}</p>
        ) : null}
        <div className="stock-filter-tabs" aria-label="股票池状态筛选">
          {[{ label: "全部", value: "all" }]
            .concat(Object.entries(stockPoolStatusLabels).map(([value, label]) => ({ label, value })))
            .map((item) => (
              <button
                className={filter === item.value ? "active" : ""}
                key={item.value}
                type="button"
                onClick={() => onChangeFilter(item.value)}
              >
                {item.label}
              </button>
            ))}
        </div>
        <DataTable
          columns={["股票", "类型", "状态", "当前价", "当前区间", "划线规则", "更新时间", "备注", "操作"]}
          empty="暂无关注股票"
        >
          {filteredStocks.map((stock) => {
            const stockZone = getStockZone(stock);
            const stockLines = normalizeStockLines(stock.lines);
            return (
              <tr className={`stock-row zone-${stockZone.tone}`} key={stock.id}>
                <td>
                  <strong>{stock.name}</strong>
                  <span>{stock.code}</span>
                </td>
                <td>
                  <span className="stock-type-chip">
                    {stockTypeLabels[normalizeStockType(stock.stockType)]}
                  </span>
                </td>
                <td>
                  <span className={`status-chip ${getStockStatusClass(stock.status)}`}>
                    {stockPoolStatusLabels[stock.status]}
                  </span>
                </td>
                <td>{stock.currentPrice ? formatCurrency(stock.currentPrice) : "--"}</td>
                <td>
                  <span className={`stock-zone-pill compact ${stockZone.tone}`}>{stockZone.label}</span>
                </td>
                <td>
                  <div className="stock-lines-summary">
                    {Object.entries(stockLineLabels)
                      .map(([field, label]) => `${label} ${stockLines[field] ? formatPlainNumber(stockLines[field]) : "--"}`)
                      .join("，")}
                  </div>
                </td>
                <td>{stock.updatedAt || "待刷新"}</td>
                <td>{stock.note || "-"}</td>
                <td>
                  <RowActions onEdit={() => onEdit(stock)} onDelete={() => onDelete(stock.id)} />
                </td>
              </tr>
            );
          })}
        </DataTable>
      </section>

      {modalOpen ? (
        <Modal title={editing ? "编辑股票" : "新增股票"} onClose={onClose}>
          <form className="form-panel modal-form" onSubmit={saveStock}>
            <div className="form-grid">
              <Input label="股票代码" value={draft.code} onChange={setCode} />
              <Input label="股票名称" value={draft.name} onChange={(value) => setDraft("name", value)} />
            </div>
            <div className="form-grid stock-meta-grid">
              <Select
                label="股票类型"
                value={draft.stockType}
                onChange={(value) => setDraft("stockType", value)}
                options={Object.entries(stockTypeLabels).map(([value, label]) => ({ label, value }))}
              />
              <Select
                label="关注状态"
                value={draft.status}
                onChange={(value) => setDraft("status", value)}
                options={Object.entries(stockPoolStatusLabels).map(([value, label]) => ({ label, value }))}
              />
              <Select
                label="参考指数"
                value={draft.referenceIndex}
                onChange={(value) => setDraft("referenceIndex", value)}
                options={stockIndexOptions.map((index) => ({ label: index.name, value: index.code }))}
              />
            </div>
            <div className="modal-section">
              <div className="modal-section-heading">
                <h3>价格划线</h3>
                <span>每只股票独立设置，当前价进入不同区间时列表颜色会变化</span>
              </div>
              <div className="form-grid stock-line-grid">
                {Object.entries(stockLineLabels).map(([field, label]) => (
                  <Input
                    key={field}
                    label={label}
                    type="number"
                    value={draft[field]}
                    onChange={(value) => setDraft(field, value)}
                  />
                ))}
              </div>
            </div>
            <Input label="备注" value={draft.note} onChange={(value) => setDraft("note", value)} />
            <div className="modal-actions">
              <button className="ghost-action" type="button" onClick={onClose}>
                取消
              </button>
              <button className="primary-action" type="submit">
                保存股票
              </button>
            </div>
          </form>
        </Modal>
      ) : null}
    </section>
  );
}

function Transactions({
  accounts,
  allowedTransactionTypes,
  assets,
  draft,
  editing,
  editTransaction,
  deleteTransaction,
  saveTransaction,
  setDraft,
  transactions,
  modalOpen,
  onCreate,
  onClose
}) {
  return (
    <section className="screen">
      <section className="panel table-panel">
        <div className="section-heading list-heading">
          <div>
            <h2>交易记录</h2>
            <span>记录交易并同步维护资产基础信息</span>
          </div>
          <button className="primary-action" type="button" onClick={onCreate}>
            新增交易
          </button>
        </div>
        <DataTable
          columns={["日期", "资产", "账户", "类型", "金额", "份额", "操作"]}
          empty="暂无交易"
        >
          {transactions.map((transaction) => {
            const asset = assets.find((item) => item.id === transaction.assetId);
            const account = accounts.find((item) => item.id === transaction.accountId);
            return (
              <tr key={transaction.id}>
                <td>{transaction.tradeDate}</td>
                <td>
                  <strong>{asset?.name}</strong>
                  <span>
                    {asset
                      ? `${asset.code} · ${marketLabels[asset.market]} · ${termLabels[asset.term]}`
                      : "-"}
                  </span>
                </td>
                <td>{account?.name}</td>
                <td>{transactionLabels[transaction.type]}</td>
                <td>{formatCurrency(transaction.amount)}</td>
                <td>{formatNumber(transaction.units)}</td>
                <td>
                  <RowActions onEdit={() => editTransaction(transaction)} onDelete={() => deleteTransaction(transaction.id)} />
                </td>
              </tr>
            );
          })}
        </DataTable>
      </section>

      {modalOpen ? (
        <Modal title={editing ? "编辑交易" : "新增交易"} onClose={onClose}>
          <form className="form-panel modal-form" onSubmit={saveTransaction}>
            <div className="modal-section">
              <div className="modal-section-heading">
                <h3>资产信息</h3>
                <span>可选择已有资产，也可直接填写新资产</span>
              </div>
              <Select
                label="选择已有资产"
                value={draft.assetId}
                onChange={(value) => {
                  const asset = assets.find((item) => item.id === value);
                  setDraft("assetId", value);
                  setDraft("assetCode", asset?.code || "");
                  setDraft("assetName", asset?.name || "");
                  setDraft("assetMarket", asset?.market || "BOND_FUND");
                  setDraft("assetTerm", asset?.term || "LONG_TERM");
                  setDraft("assetNote", asset?.note || "");
                  setDraft("type", asset?.market === "A_SHARE" ? "BUY" : "SUBSCRIBE");
                }}
                options={[{ label: "新增资产", value: "" }].concat(
                  assets.map((asset) => ({ label: `${asset.name} (${asset.code})`, value: asset.id }))
                )}
              />
              <div className="form-grid">
                <Input label="资产代码" value={draft.assetCode} onChange={(value) => setDraft("assetCode", value)} />
                <Input label="资产名称" value={draft.assetName} onChange={(value) => setDraft("assetName", value)} />
                <Select
                  label="市场"
                  value={draft.assetMarket}
                  onChange={(value) => {
                    setDraft("assetMarket", value);
                    setDraft("type", value === "A_SHARE" ? "BUY" : "SUBSCRIBE");
                  }}
                  options={[
                    { label: marketLabels.A_SHARE, value: "A_SHARE" },
                    { label: marketLabels.BOND_FUND, value: "BOND_FUND" }
                  ]}
                />
                <Select
                  label="期限"
                  value={draft.assetTerm}
                  onChange={(value) => setDraft("assetTerm", value)}
                  options={[
                    { label: termLabels.LONG_TERM, value: "LONG_TERM" },
                    { label: termLabels.SHORT_TERM, value: "SHORT_TERM" }
                  ]}
                />
              </div>
              <Input label="资产备注" value={draft.assetNote} onChange={(value) => setDraft("assetNote", value)} />
            </div>

            <div className="modal-section">
              <div className="modal-section-heading">
                <h3>交易信息</h3>
                <span>记录买入、卖出、申购或赎回</span>
              </div>
              <Select
                label="账户"
                value={draft.accountId}
                onChange={(value) => setDraft("accountId", value)}
                options={accounts.map((account) => ({ label: account.name, value: account.id }))}
              />
              <Select
                label="类型"
                value={draft.type}
                onChange={(value) => setDraft("type", value)}
                options={allowedTransactionTypes.map((type) => ({
                  label: transactionLabels[type],
                  value: type
                }))}
              />
              <div className="form-grid">
                <Input label="交易日期" type="date" value={draft.tradeDate} onChange={(v) => setDraft("tradeDate", v)} />
                <Input label="确认日期" type="date" value={draft.confirmDate} onChange={(v) => setDraft("confirmDate", v)} />
                <Input label="金额" type="number" value={draft.amount} onChange={(v) => setDraft("amount", v)} />
                <Input label="份额/股数" type="number" value={draft.units} onChange={(v) => setDraft("units", v)} />
                <Input label="价格/净值" type="number" value={draft.price} onChange={(v) => setDraft("price", v)} />
                <Input label="手续费" type="number" value={draft.fee} onChange={(v) => setDraft("fee", v)} />
                <Input label="税费" type="number" value={draft.tax} onChange={(v) => setDraft("tax", v)} />
              </div>
              <Input label="交易备注" value={draft.note} onChange={(v) => setDraft("note", v)} />
            </div>
            <div className="modal-actions">
              <button className="ghost-action" type="button" onClick={onClose}>
                取消
              </button>
              <button className="primary-action" type="submit">
                保存交易
              </button>
            </div>
          </form>
        </Modal>
      ) : null}
    </section>
  );
}

function Assets({
  assets,
  draft,
  editing,
  editAsset,
  deleteAsset,
  saveAsset,
  setDraft,
  modalOpen,
  onCreate,
  onClose
}) {
  return (
    <section className="screen">
      <section className="panel table-panel">
        <div className="section-heading list-heading">
          <div>
            <h2>资产管理</h2>
            <span>A 股与债券基金基础信息</span>
          </div>
          <button className="primary-action" type="button" onClick={onCreate}>
            新增资产
          </button>
        </div>
        <DataTable columns={["代码", "名称", "市场", "期限", "操作"]} empty="暂无资产">
          {assets.map((asset) => (
            <tr key={asset.id}>
              <td>{asset.code}</td>
              <td>
                <strong>{asset.name}</strong>
                <span>{asset.note}</span>
              </td>
              <td>{marketLabels[asset.market]}</td>
              <td>{termLabels[asset.term]}</td>
              <td>
                <RowActions onEdit={() => editAsset(asset)} onDelete={() => deleteAsset(asset.id)} />
              </td>
            </tr>
          ))}
        </DataTable>
      </section>

      {modalOpen ? (
        <Modal title={editing ? "编辑资产" : "新增资产"} onClose={onClose}>
          <form className="form-panel modal-form" onSubmit={saveAsset}>
            <Input label="代码" value={draft.code} onChange={(value) => setDraft("code", value)} />
            <Input label="名称" value={draft.name} onChange={(value) => setDraft("name", value)} />
            <Select
              label="市场"
              value={draft.market}
              onChange={(value) => setDraft("market", value)}
              options={[
                { label: marketLabels.A_SHARE, value: "A_SHARE" },
                { label: marketLabels.BOND_FUND, value: "BOND_FUND" }
              ]}
            />
            <Select
              label="期限"
              value={draft.term}
              onChange={(value) => setDraft("term", value)}
              options={[
                { label: termLabels.LONG_TERM, value: "LONG_TERM" },
                { label: termLabels.SHORT_TERM, value: "SHORT_TERM" }
              ]}
            />
            <Input label="备注" value={draft.note} onChange={(value) => setDraft("note", value)} />
            <div className="modal-actions">
              <button className="ghost-action" type="button" onClick={onClose}>
                取消
              </button>
              <button className="primary-action" type="submit">
                保存资产
              </button>
            </div>
          </form>
        </Modal>
      ) : null}
    </section>
  );
}

function Accounts({
  accounts,
  draft,
  editing,
  editAccount,
  deleteAccount,
  saveAccount,
  setDraft,
  modalOpen,
  onCreate,
  onClose
}) {
  return (
    <section className="screen">
      <section className="panel table-panel">
        <div className="section-heading list-heading">
          <div>
            <h2>账户管理</h2>
            <span>管理支付宝基金、证券账户等来源</span>
          </div>
          <button className="primary-action" type="button" onClick={onCreate}>
            新增账户
          </button>
        </div>
        <DataTable columns={["账户", "类型", "备注", "操作"]} empty="暂无账户">
          {accounts.map((account) => (
            <tr key={account.id}>
              <td>
                <strong>{account.name}</strong>
              </td>
              <td>{account.type === "FUND_PLATFORM" ? "基金平台" : account.type === "BROKERAGE" ? "证券账户" : "其他"}</td>
              <td>{account.note}</td>
              <td>
                <RowActions onEdit={() => editAccount(account)} onDelete={() => deleteAccount(account.id)} />
              </td>
            </tr>
          ))}
        </DataTable>
      </section>

      {modalOpen ? (
        <Modal title={editing ? "编辑账户" : "新增账户"} onClose={onClose}>
          <form className="form-panel modal-form" onSubmit={saveAccount}>
            <Input label="账户名称" value={draft.name} onChange={(value) => setDraft("name", value)} />
            <Select
              label="账户类型"
              value={draft.type}
              onChange={(value) => setDraft("type", value)}
              options={[
                { label: "基金平台", value: "FUND_PLATFORM" },
                { label: "证券账户", value: "BROKERAGE" },
                { label: "其他", value: "OTHER" }
              ]}
            />
            <Input label="备注" value={draft.note} onChange={(value) => setDraft("note", value)} />
            <div className="modal-actions">
              <button className="ghost-action" type="button" onClick={onClose}>
                取消
              </button>
              <button className="primary-action" type="submit">
                保存账户
              </button>
            </div>
          </form>
        </Modal>
      ) : null}
    </section>
  );
}

function Prices({
  assets,
  draft,
  editing,
  editPrice,
  deletePrice,
  prices,
  priceAssets,
  savePrice,
  setDraft,
  modalOpen,
  onCreate,
  onClose
}) {
  return (
    <section className="screen">
      <section className="panel table-panel">
        <div className="section-heading list-heading">
          <div>
            <h2>价格记录</h2>
            <span>按日期批量记录当前持仓的净值与价格</span>
          </div>
          <button className="primary-action" type="button" onClick={onCreate}>
            新增价格
          </button>
        </div>
        <DataTable columns={["日期", "资产", "价格/净值", "来源", "操作"]} empty="暂无价格">
          {prices.map((price) => {
            const asset = assets.find((item) => item.id === price.assetId);
            return (
              <tr key={price.id}>
                <td>{price.date}</td>
                <td>
                  <strong>{asset?.name}</strong>
                  <span>{asset?.code}</span>
                </td>
                <td>{formatCurrency(price.price)}</td>
                <td>{price.source === "MANUAL" ? "手动" : "自动"}</td>
                <td>
                  <RowActions onEdit={() => editPrice(price)} onDelete={() => deletePrice(price.id)} />
                </td>
              </tr>
            );
          })}
        </DataTable>
      </section>

      {modalOpen ? (
        <Modal title={editing ? "编辑价格" : "新增价格"} onClose={onClose}>
          <form className="form-panel modal-form" onSubmit={savePrice}>
            {editing ? (
              <>
                <Select
                  label="资产"
                  value={draft.assetId}
                  onChange={(value) => setDraft("assetId", value)}
                  options={assets.map((asset) => ({ label: `${asset.name} (${asset.code})`, value: asset.id }))}
                />
                <Input label="日期" type="date" value={draft.date} onChange={(value) => setDraft("date", value)} />
                <Input label="价格/净值" type="number" value={draft.price} onChange={(value) => setDraft("price", value)} />
                <Select
                  label="来源"
                  value={draft.source}
                  onChange={(value) => setDraft("source", value)}
                  options={[
                    { label: "手动", value: "MANUAL" },
                    { label: "自动", value: "AUTO" }
                  ]}
                />
                <Input label="备注" value={draft.note} onChange={(value) => setDraft("note", value)} />
              </>
            ) : (
              <>
                <div className="form-grid">
                  <Input label="价格日期" type="date" value={draft.date} onChange={(value) => setDraft("date", value)} />
                  <Select
                    label="来源"
                    value={draft.source}
                    onChange={(value) => setDraft("source", value)}
                    options={[
                      { label: "手动", value: "MANUAL" },
                      { label: "自动", value: "AUTO" }
                    ]}
                  />
                </div>
                <div className="modal-section">
                  <div className="modal-section-heading">
                    <h3>持仓价格</h3>
                    <span>填写当天各持仓资产的最新价格或基金净值</span>
                  </div>
                  {priceAssets.length ? (
                    <div className="bulk-price-list">
                      {priceAssets.map((asset) => (
                        <label className="bulk-price-row" key={asset.id}>
                          <span>
                            <strong>{asset.name}</strong>
                            <em>{asset.code} · {marketLabels[asset.market]} · {termLabels[asset.term]}</em>
                          </span>
                          <input
                            step="0.0001"
                            type="number"
                            value={draft.pricesByAsset?.[asset.id] || ""}
                            onChange={(event) =>
                              setDraft("pricesByAsset", {
                                ...(draft.pricesByAsset || {}),
                                [asset.id]: event.target.value
                              })
                            }
                            placeholder={asset.market === "BOND_FUND" ? "填写净值" : "填写股价"}
                          />
                        </label>
                      ))}
                    </div>
                  ) : (
                    <div className="empty-state">暂无持仓资产，请先新增买入或申购交易</div>
                  )}
                </div>
                <Input label="备注" value={draft.note} onChange={(value) => setDraft("note", value)} />
              </>
            )}
            <div className="modal-actions">
              <button className="ghost-action" type="button" onClick={onClose}>
                取消
              </button>
              <button className="primary-action" type="submit">
                {editing ? "保存价格" : "保存全部价格"}
              </button>
            </div>
          </form>
        </Modal>
      ) : null}
    </section>
  );
}

function Modal({ title, children, onClose }) {
  return (
    <div className="modal-backdrop" role="presentation">
      <section className="modal-card" aria-modal="true" role="dialog" aria-label={title}>
        <div className="modal-header">
          <h2>{title}</h2>
          <button className="modal-close" type="button" onClick={onClose} aria-label="关闭弹窗">
            ×
          </button>
        </div>
        {children}
      </section>
    </div>
  );
}

function Icon({ name, className = "" }) {
  const paths = {
    brand: (
      <>
        <path d="M9 8.5h6a2 2 0 0 1 2 2v7.5a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2v-7.5a2 2 0 0 1 2-2Z" />
        <path d="M9.5 8.5v-1A2.5 2.5 0 0 1 12 5h0a2.5 2.5 0 0 1 2.5 2.5v1" />
      </>
    ),
    home: (
      <>
        <path d="M4.5 11.5 12 5l7.5 6.5" />
        <path d="M6.5 10.5V19h11v-8.5" />
        <path d="M10 19v-5h4v5" />
      </>
    ),
    portfolio: (
      <>
        <path d="M7 7.5h10A2.5 2.5 0 0 1 19.5 10v7A2.5 2.5 0 0 1 17 19.5H7A2.5 2.5 0 0 1 4.5 17v-7A2.5 2.5 0 0 1 7 7.5Z" />
        <path d="M9.5 7.5V6.8A2.3 2.3 0 0 1 11.8 4.5h.4a2.3 2.3 0 0 1 2.3 2.3v.7" />
        <path d="M8 13.2h8" />
      </>
    ),
    watchlist: (
      <>
        <path d="M5.5 6.5h13v13h-13z" />
        <path d="M8.5 10h7" />
        <path d="M8.5 13h4" />
        <path d="m13.5 16 1.5 1.5 3-3.5" />
      </>
    ),
    transfer: (
      <>
        <path d="M7 8h10" />
        <path d="m14 5 3 3-3 3" />
        <path d="M17 16H7" />
        <path d="m10 13-3 3 3 3" />
      </>
    ),
    user: (
      <>
        <path d="M12 12a3.4 3.4 0 1 0 0-6.8 3.4 3.4 0 0 0 0 6.8Z" />
        <path d="M5.5 19c.9-3 3.1-4.5 6.5-4.5s5.6 1.5 6.5 4.5" />
      </>
    ),
    price: (
      <>
        <path d="M6.5 6.5h11v11h-11z" />
        <path d="M9 9h6" />
        <path d="M9 12h6" />
        <path d="M9 15h3.5" />
      </>
    ),
    wallet: (
      <>
        <path d="M5.5 8.5h11A2.5 2.5 0 0 1 19 11v6a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 3 17V7.5A2 2 0 0 1 5 5.5h10.5" />
        <path d="M15 13h4" />
        <path d="M16.2 13h.1" />
      </>
    ),
    profit: (
      <>
        <path d="M4.5 16.5 9 12l3 3 7.5-8" />
        <path d="M14.5 7h5v5" />
      </>
    ),
    rate: (
      <>
        <path d="M6.5 17.5 17.5 6.5" />
        <path d="M8 9.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z" />
        <path d="M16 18.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z" />
      </>
    ),
    today: (
      <>
        <path d="M6.5 5.5h11A2.5 2.5 0 0 1 20 8v9.5a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 17.5V8a2.5 2.5 0 0 1 2.5-2.5Z" />
        <path d="M8 4v3" />
        <path d="M16 4v3" />
        <path d="M4 10h16" />
        <path d="M8 15h4" />
      </>
    ),
    refresh: (
      <>
        <path d="M18.5 9A6.8 6.8 0 0 0 6.8 6.6L5 8.4" />
        <path d="M5 4.5v3.9h3.9" />
        <path d="M5.5 15A6.8 6.8 0 0 0 17.2 17.4l1.8-1.8" />
        <path d="M19 19.5v-3.9h-3.9" />
      </>
    )
  };

  return (
    <svg
      aria-hidden="true"
      className={className ? `app-icon ${className}` : "app-icon"}
      fill="none"
      viewBox="0 0 24 24"
    >
      <g stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2">
        {paths[name] || paths.wallet}
      </g>
    </svg>
  );
}

function Metric({ glyph, label, value, tone = "primary", sparkline }) {
  const changeRate = getSeriesChange(sparkline);
  const changeTone = getValueTone(changeRate);

  return (
    <article className="metric-card">
      <div className="metric-title">
        <span className="metric-icon" aria-hidden="true">
          <Icon name={glyph} />
        </span>
        <span>{label}</span>
      </div>
      <strong className={tone}>{value}</strong>
      <div className="metric-footer">
        <span className={`metric-change ${changeTone}`}>
          <i aria-hidden="true">{changeRate >= 0 ? "↗" : "↘"}</i>
          {formatPercent(Math.abs(changeRate))}
        </span>
        <Sparkline points={sparkline} tone={tone === "negative" ? "negative" : "primary"} />
      </div>
    </article>
  );
}

function PieChart({ segments }) {
  const colors = ["#147d7e", "#b44b63", "#d0932f", "#4767a8", "#5f7f45", "#8a5b9f"];
  let cursor = 0;
  const gradient = segments.length
    ? segments
        .map((segment, index) => {
          const start = cursor;
          const end = cursor + segment.percent * 100;
          cursor = end;
          return `${colors[index % colors.length]} ${start}% ${end}%`;
        })
        .join(", ")
    : "#e4e8ef 0% 100%";

  return (
    <div className="pie-layout">
      <div className="pie" style={{ background: `conic-gradient(${gradient})` }} aria-hidden="true" />
      <div className="legend">
        {segments.map((segment, index) => (
          <div className="legend-row" key={segment.label}>
            <i style={{ background: colors[index % colors.length] }} />
            <span>{segment.label}</span>
            <strong>{formatPercent(segment.percent)}</strong>
          </div>
        ))}
      </div>
    </div>
  );
}

function Breakdown({ title, rows }) {
  return (
    <div className="breakdown">
      <h3>{title}</h3>
      {rows.map((row) => (
        <div className="breakdown-row" key={row.label}>
          <span>{row.label}</span>
          <strong>{formatCurrency(row.value)}</strong>
        </div>
      ))}
    </div>
  );
}

function DataTable({ columns, children, empty }) {
  const rows = Array.isArray(children) ? children.filter(Boolean) : children ? [children] : [];
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column}>{column}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length ? (
            rows
          ) : (
            <tr>
              <td className="empty-cell" colSpan={columns.length}>
                {empty}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

function Input({ label, value, onChange, type = "text" }) {
  return (
    <label className="field">
      {label}
      <input
        step={type === "number" ? "0.0001" : undefined}
        type={type}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  );
}

function Select({ label, value, onChange, options, inline = false }) {
  return (
    <label className={inline ? "field inline-field" : "field"}>
      {label}
      <span className="select-control">
        <select value={value} onChange={(event) => onChange(event.target.value)}>
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </span>
    </label>
  );
}

function RowActions({ onEdit, onDelete }) {
  return (
    <div className="row-actions">
      <button className="link-action" type="button" onClick={onEdit}>
        编辑
      </button>
      <button className="link-action danger" type="button" onClick={onDelete}>
        删除
      </button>
    </div>
  );
}
