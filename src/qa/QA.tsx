import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Icon } from '../components/Icon';
import { qa, useQA, type Entry } from './state';
import './qa.css';

// The bug button, the live panel while a check runs, and the report after.
// The runner is loaded only when someone presses the button.

const inFrame = typeof window !== 'undefined' && window.self !== window.top;

let startRun: (() => void) | null = null;

export function BugButton({ className = '', label }: { className?: string; label?: string }) {
  const { phase } = useQA();
  if (inFrame) return null;
  return (
    <button type="button" className={'qa-bug ' + className} onClick={() => startRun?.()} disabled={phase === 'running'} aria-label="Run the site check" title="Run the site check">
      <Icon name="bug" size={18} />
      {label && <span>{label}</span>}
    </button>
  );
}

/** Mount once inside the router. */
export function QAOverlay() {
  const navigate = useNavigate();
  const st = useQA();

  useEffect(() => {
    startRun = async () => {
      if (qa.active) return;
      const { runQA } = await import('./runner');
      runQA(navigate);
    };
    return () => {
      startRun = null;
    };
  }, [navigate]);

  if (inFrame || st.phase === 'idle') return null;
  if (st.phase === 'running') return <Live />;
  return <Report />;
}

function Live() {
  const st = useQA();
  const pct = st.total ? Math.round((st.done / st.total) * 100) : 0;
  const passed = st.entries.filter((e) => e.ok).length;
  const failed = st.entries.length - passed;
  return (
    <div className="qa-panel" role="status" aria-live="polite">
      <div className="qa-panel-head">
        <span className="qa-pulse" aria-hidden="true" />
        <strong>Site check running</strong>
        <span className="qa-count">
          ✅ {passed} {failed > 0 && <>· ❌ {failed}</>}
        </span>
        <button type="button" className="qa-stop" onClick={() => qa.set({ stopped: true })}>
          Stop
        </button>
      </div>
      <div className="qa-bar" aria-hidden="true">
        <i style={{ width: pct + '%' }} />
      </div>
      <p className="qa-now">
        {st.done}/{st.total} · {st.current}
      </p>
      {st.preview && (
        <div className="qa-preview">
          <span>Checking at {st.preview.width}px wide</span>
          <div className="qa-preview-box" style={{ height: 800 * Math.min(1, 220 / st.preview.width) }}>
            <iframe className="qa-frame" title="Screen size check" style={{ transform: `scale(${Math.min(1, 220 / st.preview.width)})` }} />
          </div>
        </div>
      )}
      <ol className="qa-log">
        {st.entries
          .slice(-5)
          .reverse()
          .map((e, i) => (
            <li key={st.entries.length - i} className={e.ok ? '' : 'is-bad'}>
              {e.ok ? '✅' : '❌'} <b>{e.group}</b> {e.name}
            </li>
          ))}
      </ol>
    </div>
  );
}

function Report() {
  const st = useQA();
  const [copied, setCopied] = useState(false);
  const failed = st.entries.filter((e) => !e.ok);
  const passed = st.entries.length - failed.length;
  const secs = Math.round((st.finishedAt - st.startedAt) / 1000);
  const groups = [...new Set(st.entries.map((e) => e.group))];

  const text = () =>
    [
      `Stone House site check: ${passed} passed, ${failed.length} failed${st.stopped ? ' (stopped early)' : ''}`,
      `${new Date(st.finishedAt).toLocaleString()} · ${st.width}px wide · ${secs}s · ${navigator.userAgent}`,
      '',
      ...st.entries.map((e) => `${e.ok ? 'PASS' : 'FAIL'}  ${e.group} · ${e.name}${e.detail ? ' — ' + e.detail : ''}`),
    ].join('\n');

  async function copy() {
    try {
      await navigator.clipboard.writeText(text());
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="qa-report" role="dialog" aria-modal="true" aria-label="Site check report">
      <div className="qa-scrim" onClick={() => qa.reset()} />
      <div className="qa-sheet">
        <div className="qa-sheet-head">
          <div>
            <h2>{failed.length ? `${failed.length} check${failed.length > 1 ? 's' : ''} failed` : 'Everything passed'}</h2>
            <p>
              ✅ {passed} passed · ❌ {failed.length} failed · {secs}s · tested at {st.width}px
              {st.stopped && ' · stopped early'}
            </p>
          </div>
          <button type="button" className="qa-x" onClick={() => qa.reset()} aria-label="Close report">
            <Icon name="close" size={18} />
          </button>
        </div>
        <div className="qa-sheet-body">
          <p className="qa-note">
            Bookings ran as dry runs: nothing was sent or saved. Flows ran at your screen width; every page was also checked at 320, 393, 768 and 1280px. You’re back where you started.
          </p>
          {failed.length > 0 && (
            <section className="qa-fails">
              <h3>Failed</h3>
              {failed.map((e, i) => (
                <Row key={i} e={e} showGroup />
              ))}
            </section>
          )}
          {groups.map((g) => {
            const list = st.entries.filter((e) => e.group === g);
            const bad = list.filter((e) => !e.ok).length;
            return (
              <details key={g} className="qa-group" open={bad > 0}>
                <summary>
                  <span className="qa-chev" aria-hidden="true">
                    <Icon name="chevR" size={16} />
                  </span>
                  <span className="qa-group-name">{g}</span>
                  <em className={bad ? 'is-bad' : ''}>
                    {bad ? `${bad} failed` : 'all passed'} · {list.length - bad}/{list.length}
                  </em>
                </summary>
                <div className="qa-sub">
                  {list.map((e, i) => (
                    <Row key={i} e={e} sub />
                  ))}
                </div>
              </details>
            );
          })}
        </div>
        <div className="qa-sheet-foot">
          <button type="button" className="qa-btn" onClick={copy}>
            {copied ? 'Copied' : 'Copy report'}
          </button>
          <button
            type="button"
            className="qa-btn qa-btn--primary"
            onClick={() => {
              qa.reset();
              startRun?.();
            }}
          >
            Run again
          </button>
        </div>
      </div>
    </div>
  );
}

function Row({ e, sub, showGroup }: { e: Entry; sub?: boolean; showGroup?: boolean }) {
  return (
    <div className={'qa-row' + (e.ok ? '' : ' is-bad') + (sub ? ' qa-row--sub' : '')}>
      <span className="qa-mark">{sub ? <i aria-label={e.ok ? 'passed' : 'failed'} /> : e.ok ? '✅' : '❌'}</span>
      <div>
        {showGroup && <span className="qa-in">{e.group}</span>}
        <strong>{e.name}</strong>
        {e.detail && <small>{e.detail}</small>}
      </div>
      <em>{e.ms ? `${(e.ms / 1000).toFixed(1)}s` : ''}</em>
    </div>
  );
}
