import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  Coins,
  X,
  XCircle,
} from 'lucide-react';
import {
  collection,
  deleteDoc,
  doc,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  db,
  getFriendlyFirestoreMessage,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import { LIMITS } from '../types';
import { formatTimestamp } from '../utils/matching';

function parseSession(id, data) {
  const rawStatus = data.status;
  const status =
    rawStatus === 'confirmed' || rawStatus === 'declined' ? rawStatus : 'pending';

  return {
    sessionId: typeof data.sessionId === 'string' ? data.sessionId : id,
    swapId: typeof data.swapId === 'string' ? data.swapId : '',
    teacherId: typeof data.teacherId === 'string' ? data.teacherId : '',
    teacherName: typeof data.teacherName === 'string' ? data.teacherName : 'Member',
    learnerId: typeof data.learnerId === 'string' ? data.learnerId : '',
    learnerName: typeof data.learnerName === 'string' ? data.learnerName : 'Member',
    skill: typeof data.skill === 'string' ? data.skill : '',
    status,
    createdAt: data.createdAt ?? null,
    updatedAt: data.updatedAt ?? null,
  };
}

function SessionStatusLabel({ status }) {
  if (status === 'confirmed') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-800">
        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
        Confirmed
      </span>
    );
  }
  if (status === 'declined') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600">
        <XCircle className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
        Not completed
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-800">
      <Clock className="w-3.5 h-3.5 text-amber-600" aria-hidden="true" />
      Awaiting confirmation
    </span>
  );
}

export function SwapSessionsPanel({
  swap,
  currentUserId,
  currentUserName,
  wallet,
  onClose,
}) {
  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [actionError, setActionError] = useState('');
  const [logging, setLogging] = useState(false);
  const [busyId, setBusyId] = useState(null);

  const isIncoming = swap.toUserId === currentUserId;
  const partnerId = isIncoming ? swap.fromUserId : swap.toUserId;
  const partnerName = isIncoming ? swap.fromUserName : swap.toUserName;
  const skillITeach = isIncoming ? swap.requestSkill : swap.offerSkill;
  const balance = wallet?.balance ?? 0;

  useEffect(() => {
    setLoading(true);
    setLoadError('');
    const path = `swaps/${swap.swapId}/sessions`;
    const liveQuery = query(
      collection(db, path),
      orderBy('createdAt', 'desc'),
      limit(50)
    );

    const unsubscribe = onSnapshot(
      liveQuery,
      (snapshot) => {
        setSessions(snapshot.docs.map((d) => parseSession(d.id, d.data())));
        setLoading(false);
      },
      (err) => {
        setLoadError(getFriendlyFirestoreMessage(err));
        setLoading(false);
        try {
          handleFirestoreError(err, OperationType.LIST, path);
        } catch {
          // Logged via handleFirestoreError
        }
      }
    );

    return unsubscribe;
  }, [swap.swapId]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const handleLogSession = async () => {
    setLogging(true);
    setActionError('');
    const sessionsPath = `swaps/${swap.swapId}/sessions`;
    const newRef = doc(collection(db, sessionsPath));
    const docPath = `${sessionsPath}/${newRef.id}`;

    try {
      const now = serverTimestamp();
      await setDoc(newRef, {
        sessionId: newRef.id,
        swapId: swap.swapId,
        teacherId: currentUserId,
        teacherName: (currentUserName.trim() || 'Member').slice(0, LIMITS.NAME_MAX),
        learnerId: partnerId,
        learnerName: partnerName.slice(0, LIMITS.NAME_MAX),
        skill: skillITeach.slice(0, LIMITS.SKILL_MAX),
        status: 'pending',
        createdAt: now,
        updatedAt: now,
      });
    } catch (err) {
      setActionError(getFriendlyFirestoreMessage(err));
      try {
        handleFirestoreError(err, OperationType.CREATE, docPath);
      } catch {
        // Logged via handleFirestoreError
      }
    } finally {
      setLogging(false);
    }
  };

  const handleConfirm = async (session) => {
    if (balance < 1) {
      setActionError(
        'You need at least 1 credit to confirm a learning session. Teach a session to earn +1 credit.'
      );
      return;
    }

    setBusyId(session.sessionId);
    setActionError('');
    const sessionPath = `swaps/${swap.swapId}/sessions/${session.sessionId}`;

    try {
      const batch = writeBatch(db);
      const now = serverTimestamp();

      batch.update(doc(db, 'swaps', swap.swapId, 'sessions', session.sessionId), {
        status: 'confirmed',
        updatedAt: now,
      });
      batch.update(doc(db, 'users', session.learnerId, 'private', 'wallet'), {
        balance: increment(-1),
        spentTotal: increment(1),
        lastSessionId: session.sessionId,
        lastSwapId: swap.swapId,
        updatedAt: now,
      });
      batch.update(doc(db, 'users', session.teacherId, 'private', 'wallet'), {
        balance: increment(1),
        earnedTotal: increment(1),
        lastSessionId: session.sessionId,
        lastSwapId: swap.swapId,
        updatedAt: now,
      });

      await batch.commit();
    } catch (err) {
      const raw = err instanceof Error ? err.message : String(err);
      if (raw.includes('NOT_FOUND') || raw.includes('No document to update')) {
        setActionError(
          `Ask ${session.teacherName} to open Skill Swap once so their credit wallet is active, then try confirming again.`
        );
      } else {
        setActionError(getFriendlyFirestoreMessage(err));
      }
      try {
        handleFirestoreError(err, OperationType.WRITE, sessionPath);
      } catch {
        // Logged via handleFirestoreError
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleDecline = async (session) => {
    setBusyId(session.sessionId);
    setActionError('');
    const sessionPath = `swaps/${swap.swapId}/sessions/${session.sessionId}`;
    try {
      await updateDoc(doc(db, 'swaps', swap.swapId, 'sessions', session.sessionId), {
        status: 'declined',
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      setActionError(getFriendlyFirestoreMessage(err));
      try {
        handleFirestoreError(err, OperationType.UPDATE, sessionPath);
      } catch {
        // Logged via handleFirestoreError
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleCancel = async (session) => {
    setBusyId(session.sessionId);
    setActionError('');
    const sessionPath = `swaps/${swap.swapId}/sessions/${session.sessionId}`;
    try {
      await deleteDoc(doc(db, 'swaps', swap.swapId, 'sessions', session.sessionId));
    } catch (err) {
      setActionError(getFriendlyFirestoreMessage(err));
      try {
        handleFirestoreError(err, OperationType.DELETE, sessionPath);
      } catch {
        // Logged via handleFirestoreError
      }
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="sessions-panel-title"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/45 backdrop-blur-[2px] sm:p-4"
    >
      <div className="w-full sm:max-w-lg max-h-[90vh] bg-white sm:rounded-2xl rounded-t-2xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-start justify-between gap-4 bg-white shrink-0">
          <div>
            <h2 id="sessions-panel-title" className="text-lg font-bold text-slate-950">
              Sessions &amp; credits with {partnerName}
            </h2>
            <p className="mt-1 inline-flex items-center gap-1.5 text-xs text-slate-600 tabular-nums">
              <Coins className="w-3.5 h-3.5 text-blue-700 shrink-0" aria-hidden="true" />
              <span>
                Your balance: <strong className="font-semibold text-slate-900">{balance}</strong>{' '}
                {balance === 1 ? 'credit' : 'credits'} · +1 teach / -1 learn
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sessions panel"
            className="p-2 -mr-1 -mt-1 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-5 py-4 bg-blue-50/60 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 shrink-0">
          <div className="text-xs sm:text-sm text-slate-700">
            Finished teaching <strong className="font-semibold text-slate-900">{skillITeach}</strong>?
            Credits move only after {partnerName} confirms.
          </div>
          <button
            type="button"
            disabled={logging}
            onClick={handleLogSession}
            className="px-4 py-2 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            {logging ? 'Logging...' : 'Log taught session'}
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 bg-slate-50 space-y-3">
          {actionError && (
            <div
              role="alert"
              className="flex items-start gap-2 p-3 rounded-xl bg-red-50 border border-red-200 text-xs sm:text-sm text-red-800"
            >
              <AlertCircle className="w-4 h-4 text-red-700 mt-0.5 shrink-0" aria-hidden="true" />
              <span>{actionError}</span>
            </div>
          )}

          {loading && (
            <p className="text-sm text-slate-500 text-center py-8">Loading sessions...</p>
          )}

          {!loading && loadError && (
            <div
              role="alert"
              className="flex items-start gap-2 p-3.5 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800"
            >
              <AlertCircle className="w-4 h-4 text-red-700 mt-0.5 shrink-0" aria-hidden="true" />
              <span>{loadError}</span>
            </div>
          )}

          {!loading && !loadError && sessions.length === 0 && (
            <div className="bg-white border border-slate-200 rounded-xl p-6 text-center">
              <p className="text-sm font-semibold text-slate-900">No sessions logged yet</p>
              <p className="mt-1 text-xs sm:text-sm text-slate-500">
                When a teaching session happens, the teacher logs it here. Once the learner
                confirms, 1 credit moves automatically.
              </p>
            </div>
          )}

          {!loading &&
            !loadError &&
            sessions.map((session) => {
              const iAmLearner = session.learnerId === currentUserId;
              const isBusy = busyId === session.sessionId;

              return (
                <div
                  key={session.sessionId}
                  className="bg-white border border-slate-200 rounded-xl p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-slate-900">
                        {iAmLearner ? `${session.teacherName} taught you` : `You taught ${session.learnerName}`}{' '}
                        {session.skill}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {formatTimestamp(session.createdAt)}
                        {session.status === 'confirmed' && (
                          <> · {iAmLearner ? '-1 credit' : '+1 credit'}</>
                        )}
                      </p>
                    </div>
                    <SessionStatusLabel status={session.status} />
                  </div>

                  {iAmLearner && session.status === 'pending' && (
                    <div className="pt-2 border-t border-slate-100 space-y-2">
                      {balance < 1 && (
                        <p className="text-xs text-amber-800">
                          You have 0 credits. Teach a session to earn +1 credit before confirming.
                        </p>
                      )}
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={isBusy || balance < 1}
                          onClick={() => handleConfirm(session)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors disabled:opacity-50"
                        >
                          <Check className="w-4 h-4" aria-hidden="true" />
                          {isBusy ? 'Confirming...' : 'Confirm session (-1 credit)'}
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleDecline(session)}
                          className="px-3.5 py-2 text-xs sm:text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors disabled:opacity-50"
                        >
                          Not completed
                        </button>
                      </div>
                    </div>
                  )}

                  {!iAmLearner && session.status === 'pending' && (
                    <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-3">
                      <span className="text-xs text-slate-500">
                        Waiting for {session.learnerName} to confirm (+1 credit after).
                      </span>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleCancel(session)}
                        className="text-xs font-semibold text-slate-600 hover:text-red-700 transition-colors disabled:opacity-50"
                      >
                        {isBusy ? 'Cancelling...' : 'Cancel'}
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
        </div>
      </div>
    </div>
  );
}
