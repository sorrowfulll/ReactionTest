import React, { useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { clearHistory, deleteRecord, readHistory, saveRecord } from "./storage.js";

const TEST_COUNT = 5;
const WAIT_MIN = 1500;
const WAIT_MAX = 4500;
const TIMEOUT_MS = 3000;

const statusText = {
  idle: "准备开始",
  waiting: "等待绿色出现",
  ready: "点击！",
  tooSoon: "太早了",
  miss: "未响应",
  result: "本次完成",
  finished: "测试完成"
};

function randomWait() {
  return WAIT_MIN + Math.floor(Math.random() * (WAIT_MAX - WAIT_MIN + 1));
}

function getEventTime(event) {
  const now = performance.now();
  return event.timeStamp > 0 && event.timeStamp < now + 1000 ? event.timeStamp : now;
}

function makeRecord(rounds) {
  const average = Math.round(rounds.reduce((sum, value) => sum + value, 0) / rounds.length);
  return {
    id: `${Date.now()}-${crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2)}`,
    createdAt: new Date().toISOString(),
    rounds,
    average,
    best: Math.min(...rounds),
    worst: Math.max(...rounds)
  };
}

function formatDate(value) {
  return new Intl.DateTimeFormat("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit"
  }).format(new Date(value));
}

function App() {
  const [tab, setTab] = useState("test");
  const [history, setHistory] = useState(() => readHistory());
  const [status, setStatus] = useState("idle");
  const [rounds, setRounds] = useState([]);
  const [lastResult, setLastResult] = useState(null);
  const readyAt = useRef(0);
  const waitTimer = useRef(null);
  const missTimer = useRef(null);
  const frameTimer = useRef(null);
  const padRef = useRef(null);
  const pressHandlerRef = useRef(null);

  const currentRound = Math.min(rounds.length + 1, TEST_COUNT);
  const isTesting = status === "waiting" || status === "ready" || status === "result";
  const summary = useMemo(() => getSummary(history), [history]);

  useEffect(() => {
    return () => clearTimers();
  }, []);

  useEffect(() => {
    pressHandlerRef.current = handlePadPress;
  });

  useEffect(() => {
    const pad = padRef.current;
    if (!pad) return undefined;

    const handleNativePress = (event) => {
      pressHandlerRef.current?.(event);
    };

    pad.addEventListener("pointerdown", handleNativePress, { passive: false });
    return () => {
      pad.removeEventListener("pointerdown", handleNativePress);
    };
  }, []);

  function clearTimers() {
    clearTimeout(waitTimer.current);
    clearTimeout(missTimer.current);
    cancelAnimationFrame(frameTimer.current);
  }

  function startTest() {
    clearTimers();
    setTab("test");
    setRounds([]);
    setLastResult(null);
    queueRound([]);
  }

  function pauseTest() {
    clearTimers();
    setStatus("idle");
    setRounds([]);
    setLastResult(null);
  }

  function queueRound(existingRounds) {
    clearTimers();
    setStatus("waiting");

    waitTimer.current = setTimeout(() => {
      readyAt.current = performance.now();
      flushSync(() => {
        setStatus("ready");
      });
      frameTimer.current = requestAnimationFrame((paintTime) => {
        readyAt.current = paintTime;
        missTimer.current = setTimeout(() => {
          setStatus("miss");
          setTimeout(() => queueRound(existingRounds), 900);
        }, TIMEOUT_MS);
      });
    }, randomWait());
  }

  function finishAttempt(nextRounds) {
    if (nextRounds.length === TEST_COUNT) {
      const record = makeRecord(nextRounds);
      setStatus("finished");
      setLastResult(record);
      setHistory(saveRecord(record));
      return;
    }

    setStatus("result");
    setTimeout(() => queueRound(nextRounds), 850);
  }

  function handlePadPress(event) {
    event.preventDefault();

    if (status === "idle" || status === "finished" || status === "tooSoon" || status === "miss") {
      startTest();
      return;
    }

    if (status === "waiting") {
      clearTimers();
      setStatus("tooSoon");
      setTimeout(() => queueRound(rounds), 950);
      return;
    }

    if (status === "ready") {
      clearTimers();
      const reaction = Math.round(getEventTime(event) - readyAt.current);
      const nextRounds = [...rounds, reaction];
      setRounds(nextRounds);
      finishAttempt(nextRounds);
    }
  }

  function handleDelete(id) {
    setHistory(deleteRecord(id));
  }

  function handleClear() {
    if (history.length && window.confirm("清空全部历史记录？")) {
      setHistory(clearHistory());
    }
  }

  return (
    <main className="app">
      <header className="topbar">
        <div>
          <p className="eyebrow">Reaction Test</p>
          <h1>反应测试</h1>
        </div>
        <div className="top-actions">
          <button className="ghost-button" type="button" onClick={startTest}>
            重新开始
          </button>
          <button className="ghost-button" type="button" onClick={pauseTest} disabled={!isTesting}>
            暂停
          </button>
        </div>
      </header>

      <section className={tab === "test" ? "view active" : "view"} aria-hidden={tab !== "test"}>
        <ReactionPad
          padRef={padRef}
          status={status}
          currentRound={currentRound}
          rounds={rounds}
          lastResult={lastResult}
        />
        <Stats summary={summary} />
      </section>

      <section className={tab === "history" ? "view active" : "view"} aria-hidden={tab !== "history"}>
        <History records={history} onDelete={handleDelete} onClear={handleClear} />
      </section>

      <section className={tab === "chart" ? "view active" : "view"} aria-hidden={tab !== "chart"}>
        <Trend records={history} summary={summary} />
      </section>

      <nav className={isTesting ? "tabs muted" : "tabs"} aria-label="主导航">
        <button className={tab === "test" ? "selected" : ""} type="button" onClick={() => setTab("test")}>
          测试
        </button>
        <button className={tab === "history" ? "selected" : ""} type="button" onClick={() => setTab("history")}>
          历史
        </button>
        <button className={tab === "chart" ? "selected" : ""} type="button" onClick={() => setTab("chart")}>
          图表
        </button>
      </nav>
    </main>
  );
}

function ReactionPad({ padRef, status, currentRound, rounds, lastResult }) {
  const latest = rounds.at(-1);
  const classes = ["reaction-pad", status].join(" ");

  return (
    <button className={classes} type="button" ref={padRef}>
      <span className="pad-status">{statusText[status]}</span>
      <strong>
        {status === "finished" && lastResult ? `${lastResult.average} ms` : status === "ready" ? "点击屏幕" : "保持专注"}
      </strong>
      <span className="pad-detail">
        {status === "finished" && lastResult
          ? `5 次平均，最快 ${lastResult.best} ms`
          : latest
            ? `上一次 ${latest} ms`
            : `第 ${currentRound} / ${TEST_COUNT} 次`}
      </span>
      <Progress rounds={rounds} />
    </button>
  );
}

function Progress({ rounds }) {
  return (
    <div className="progress" aria-label="测试进度">
      {Array.from({ length: TEST_COUNT }).map((_, index) => (
        <span key={index} className={index < rounds.length ? "done" : ""} />
      ))}
    </div>
  );
}

function Stats({ summary }) {
  return (
    <div className="stats-grid">
      <Metric label="测试次数" value={summary.count} />
      <Metric label="历史最佳" value={summary.best ? `${summary.best} ms` : "-"} />
      <Metric label="总平均" value={summary.average ? `${summary.average} ms` : "-"} />
    </div>
  );
}

function Metric({ label, value }) {
  return (
    <div className="metric">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function History({ records, onDelete, onClear }) {
  return (
    <div className="panel">
      <div className="panel-head">
        <h2>历史记录</h2>
        <button className="text-button" type="button" onClick={onClear} disabled={!records.length}>
          清空
        </button>
      </div>

      {!records.length ? (
        <EmptyState text="完成一次测试后，这里会保存本地记录。" />
      ) : (
        <div className="record-list">
          {records.map((record) => (
            <article className="record-card" key={record.id}>
              <div>
                <time>{formatDate(record.createdAt)}</time>
                <strong>{record.average} ms</strong>
              </div>
              <p>{record.rounds.map((value) => `${value}`).join(" / ")} ms</p>
              <footer>
                <span>最快 {record.best} ms</span>
                <span>最慢 {record.worst} ms</span>
                <button type="button" onClick={() => onDelete(record.id)}>删除</button>
              </footer>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

function Trend({ records, summary }) {
  const chartRecords = records.slice(0, 30).reverse();

  return (
    <div className="panel">
      <div className="panel-head">
        <h2>变化趋势</h2>
        <span className="subtle">最近 {chartRecords.length} 次</span>
      </div>

      {!chartRecords.length ? (
        <EmptyState text="暂无图表数据。" />
      ) : (
        <>
          <LineChart records={chartRecords} />
          <div className="stats-grid compact">
            <Metric label="最近一次" value={`${records[0].average} ms`} />
            <Metric label="历史最佳" value={`${summary.best} ms`} />
          </div>
        </>
      )}
    </div>
  );
}

function LineChart({ records }) {
  const width = 640;
  const height = 320;
  const padding = 34;
  const values = records.map((record) => record.average);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = Math.max(max - min, 40);

  const points = values.map((value, index) => {
    const x = records.length === 1 ? width / 2 : padding + (index / (records.length - 1)) * (width - padding * 2);
    const y = height - padding - ((value - (min - 20)) / (span + 40)) * (height - padding * 2);
    return { x, y, value };
  });

  const d = points.map((point, index) => `${index === 0 ? "M" : "L"} ${point.x} ${point.y}`).join(" ");

  return (
    <svg className="chart" viewBox={`0 0 ${width} ${height}`} role="img" aria-label="平均反应时间变化折线图">
      <line x1={padding} y1={height - padding} x2={width - padding} y2={height - padding} />
      <line x1={padding} y1={padding} x2={padding} y2={height - padding} />
      <path d={d} />
      {points.map((point, index) => (
        <g key={`${point.x}-${point.y}`}>
          <circle cx={point.x} cy={point.y} r="7" />
          {(index === 0 || index === points.length - 1) && (
            <text x={point.x} y={point.y - 14} textAnchor="middle">{point.value}ms</text>
          )}
        </g>
      ))}
      <text x={padding} y={padding - 8}>{max}ms</text>
      <text x={padding} y={height - 8}>{min}ms</text>
    </svg>
  );
}

function EmptyState({ text }) {
  return <div className="empty">{text}</div>;
}

function getSummary(records) {
  if (!records.length) {
    return { count: 0, best: null, average: null };
  }

  const averages = records.map((record) => record.average);
  return {
    count: records.length,
    best: Math.min(...averages),
    average: Math.round(averages.reduce((sum, value) => sum + value, 0) / averages.length)
  };
}

export default App;
