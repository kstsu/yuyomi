import { useState } from 'react';
import { useApp } from '../lib/store';
import { MotionButton } from './motion';

/**
 * Shown instead of the app when saved progress could not be loaded. Saving is blocked while this is visible,
 * so nothing the user does can overwrite the old data. The unreadable data was already copied to a backup key.
 */
export function Recovery() {
  const { loadProblem, retryLoad, startFresh, restoreBackup } = useApp();
  const [confirming, setConfirming] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  if (!loadProblem) return null;
  return (
    <main className="content" aria-labelledby="rec-title">
      <div className="banner error" role="alert">
        <div className="banner-body">
          <h1 id="rec-title">Your saved progress could not be loaded</h1>
          <p>{loadProblem.message}</p>
          <p>
            Nothing has been overwritten. {loadProblem.backupKey
              ? <>A copy of the unreadable data was kept under <code>{loadProblem.backupKey}</code>.</>
              : <>The app could not make a copy, so the original data was left untouched.</>}
            {' '}Saving is paused until you choose an option below.
          </p>
          <div className="row">
            <MotionButton type="button" className="btn primary" onClick={retryLoad}>Retry</MotionButton>
            {loadProblem.hasBackup && (
              <MotionButton type="button" className="btn" onClick={async () => { if (!(await restoreBackup())) setNote('The backup could not be read either.'); }}>
                Restore the last good backup
              </MotionButton>
            )}
            {!confirming
              ? <MotionButton type="button" className="btn danger" onClick={() => setConfirming(true)}>Start fresh…</MotionButton>
              : (
                <span className="row" role="group" aria-label="Confirm starting fresh">
                  <span>Start with empty progress? The unreadable data stays in its backup copy.</span>
                  <MotionButton type="button" className="btn danger" autoFocus onClick={startFresh}>Yes, start fresh</MotionButton>
                  <MotionButton type="button" className="btn" onClick={() => setConfirming(false)}>Cancel</MotionButton>
                </span>
              )}
          </div>
          {note && <p role="status">{note}</p>}
        </div>
      </div>
    </main>
  );
}
