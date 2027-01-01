import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeftRight,
  Check,
  CheckCircle2,
  Clock,
  Coins,
  MessageSquare,
  Star,
  X,
  XCircle,
} from 'lucide-react';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, getFriendlyFirestoreMessage, handleFirestoreError, OperationType } from '../lib/firebase';
import { useAuth } from '../context/AuthContext';
import { formatTimestamp } from '../utils/matching';
import { SwapChatPanel } from './SwapChatPanel';
import { RateSwapModal } from './RateSwapModal';
import { SwapSessionsPanel } from './SwapSessionsPanel';

function parseSwap(id, data) {
  const statusVal = data.status;
  const status =
    statusVal === 'accepted' ||
    statusVal === 'rejected' ||
    statusVal === 'completed'
      ? statusVal
      : 'pending';

  return {
    swapId: typeof data.swapId === 'string' ? data.swapId : id,
    fromUserId: typeof data.fromUserId === 'string' ? data.fromUserId : '',
    fromUserName: typeof data.fromUserName === 'string' ? data.fromUserName : 'Member',
    toUserId: typeof data.toUserId === 'string' ? data.toUserId : '',
    toUserName: typeof data.toUserName === 'string' ? data.toUserName : 'Member',
    offerSkill: typeof data.offerSkill === 'string' ? data.offerSkill : '',
    requestSkill: typeof data.requestSkill === 'string' ? data.requestSkill : '',
    message: typeof data.message === 'string' ? data.message : '',
    status,
    participants: Array.isArray(data.participants)
      ? data.participants.filter((p) => typeof p === 'string')
      : [],
    createdAt: data.createdAt ?? null,
    updatedAt: data.updatedAt ?? null,
  };
}

function StatusLabel({ status }) {
  if (status === 'completed') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-800">
        <CheckCircle2 className="w-4 h-4 text-emerald-700" aria-hidden="true" />
        Completed
      </span>
    );
  }
  if (status === 'accepted') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-800">
        <CheckCircle2 className="w-4 h-4 text-blue-700" aria-hidden="true" />
        Accepted
      </span>
    );
  }
  if (status === 'rejected') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600">
        <XCircle className="w-4 h-4 text-slate-500" aria-hidden="true" />
        Rejected
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-800">
      <Clock className="w-4 h-4 text-amber-600" aria-hidden="true" />
      Pending
    </span>
  );
}

export function MySwapsPage({ onNavigate }) {
  const { user, profile, wallet, authReady } = useAuth();
  const [swaps, setSwaps] = useState([]);
  const [myReviewsBySwap, setMyReviewsBySwap] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [filter, setFilter] = useState('all');
  const [activeChatSwapId, setActiveChatSwapId] = useState(null);
  const [ratingSwapId, setRatingSwapId] = useState(null);
  const [sessionsSwapId, setSessionsSwapId] = useState(null);

  const uid = user?.uid;

  useEffect(() => {
    if (!authReady || !uid) {
      setSwaps([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError('');
    const path = 'swaps';
    const liveQuery = query(
      collection(db, path),
      where('participants', 'array-contains', uid),
      limit(50)
    );

    const unsubscribe = onSnapshot(
      liveQuery,
      (snapshot) => {
        const rows = snapshot.docs
          .map((d) => parseSwap(d.id, d.data()))
          .sort((a, b) => {
            const aTime = a.createdAt?.toMillis?.() ?? 0;
            const bTime = b.createdAt?.toMillis?.() ?? 0;
            return bTime - aTime;
          });
        setSwaps(rows);
        setLoading(false);
      },
      (err) => {
        setError(getFriendlyFirestoreMessage(err));
        setLoading(false);
        try {
          handleFirestoreError(err, OperationType.LIST, path);
        } catch {
          // Logged via handleFirestoreError
        }
      }
    );

    return unsubscribe;
  }, [authReady, uid]);

  useEffect(() => {
    if (!authReady || !uid) {
      setMyReviewsBySwap({});
      return;
    }

    let active = true;
    const loadMyReviews = async () => {
      const path = 'reviews';
      try {
        const q = query(
          collection(db, path),
          where('rating', 'in', [1, 2, 3, 4, 5]),
          limit(200)
        );
        const snap = await getDocs(q);
        if (!active) return;
        const map = {};
        for (const d of snap.docs) {
          const data = d.data();
          if (data.reviewerId === uid && typeof data.swapId === 'string') {
            map[data.swapId] = {
              reviewId: typeof data.reviewId === 'string' ? data.reviewId : d.id,
              swapId: data.swapId,
              reviewerId: uid,
              reviewerName: typeof data.reviewerName === 'string' ? data.reviewerName : 'You',
              revieweeId: typeof data.revieweeId === 'string' ? data.revieweeId : '',
              rating: typeof data.rating === 'number' ? data.rating : 0,
              comment: typeof data.comment === 'string' ? data.comment : '',
              createdAt: data.createdAt ?? null,
            };
          }
        }
        setMyReviewsBySwap(map);
      } catch (err) {
        try {
          handleFirestoreError(err, OperationType.LIST, path);
        } catch {
          // Logged via handleFirestoreError
        }
      }
    };

    void loadMyReviews();
    return () => {
      active = false;
    };
  }, [authReady, uid]);

  const filtered = useMemo(() => {
    if (!uid) return [];
    return swaps.filter((swap) => {
      if (filter === 'incoming') return swap.toUserId === uid;
      if (filter === 'sent') return swap.fromUserId === uid;
      if (filter === 'accepted') return swap.status === 'accepted';
      if (filter === 'completed') return swap.status === 'completed';
      return true;
    });
  }, [swaps, uid, filter]);

  const handleDecision = async (swapId, nextStatus) => {
    setBusyId(swapId);
    setActionError('');
    const path = `swaps/${swapId}`;
    try {
      await updateDoc(doc(db, 'swaps', swapId), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      setActionError(getFriendlyFirestoreMessage(err));
      try {
        handleFirestoreError(err, OperationType.UPDATE, path);
      } catch {
        // Logged via handleFirestoreError
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleCancel = async (swapId) => {
    setBusyId(swapId);
    setActionError('');
    const path = `swaps/${swapId}`;
    try {
      await deleteDoc(doc(db, 'swaps', swapId));
    } catch (err) {
      setActionError(getFriendlyFirestoreMessage(err));
      try {
        handleFirestoreError(err, OperationType.DELETE, path);
      } catch {
        // Logged via handleFirestoreError
      }
    } finally {
      setBusyId(null);
    }
  };

  if (!authReady) {
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <p className="text-sm text-slate-600">Loading...</p>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div className="border border-slate-200 rounded-2xl p-8 sm:p-10 bg-white text-center">
          <h1 className="text-2xl font-bold text-slate-950">Sign in to view your swaps</h1>
          <p className="mt-2 text-sm sm:text-base text-slate-600 max-w-md mx-auto">
            Track incoming and sent swap requests, and accept or reject offers in one place.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('auth', 'signup')}
              className="px-5 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors"
            >
              Join Free
            </button>
            <button
              type="button"
              onClick={() => onNavigate('auth', 'login')}
              className="px-5 py-2.5 text-sm font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors"
            >
              Log in
            </button>
          </div>
        </div>
      </div>
    );
  }

  const tabs = [
    { id: 'all', label: 'All' },
    { id: 'incoming', label: 'Incoming' },
    { id: 'sent', label: 'Sent' },
    { id: 'accepted', label: 'Accepted' },
    { id: 'completed', label: 'Completed' },
  ];

  return (
    <div className="bg-slate-50 min-h-[calc(100vh-140px)] py-10 sm:py-14">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 mb-8">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-950">
              My Swaps
            </h1>
            <p className="mt-1.5 text-sm sm:text-base text-slate-600">
              Accept or reject incoming requests and track the status of requests you have sent.
            </p>
            {wallet && (
              <p className="mt-2 inline-flex items-center gap-1.5 text-sm font-medium text-slate-700 tabular-nums">
                <Coins className="w-4 h-4 text-blue-700 shrink-0" aria-hidden="true" />
                <span>
                  {wallet.balance} {wallet.balance === 1 ? 'credit' : 'credits'} available
                </span>
                <span className="text-slate-400 font-normal">
                  · +1 teach / -1 learn
                </span>
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => onNavigate('browse')}
            className="self-start sm:self-auto px-4 py-2 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            Browse skills
          </button>
        </div>

        <div className="mb-6 inline-flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`px-3.5 py-1.5 text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                filter === tab.id
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {actionError && (
          <div
            role="alert"
            className="mb-5 flex items-start gap-2.5 p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800"
          >
            <AlertCircle className="w-4 h-4 text-red-700 mt-0.5 shrink-0" aria-hidden="true" />
            <span>{actionError}</span>
          </div>
        )}

        {loading && (
          <div className="space-y-4">
            {[1, 2].map((i) => (
              <div key={i} className="h-32 bg-white border border-slate-200 rounded-2xl animate-pulse" />
            ))}
          </div>
        )}

        {!loading && error && (
          <div role="alert" className="bg-white border border-red-200 rounded-2xl p-8 text-center">
            <AlertCircle className="w-7 h-7 text-red-700 mx-auto mb-3" aria-hidden="true" />
            <h2 className="text-base font-bold text-slate-900">Could not load your swaps</h2>
            <p className="mt-1 text-sm text-slate-600">{error}</p>
          </div>
        )}

        {!loading && !error && filtered.length === 0 && (
          <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center">
            <h2 className="text-lg font-bold text-slate-900">
              {filter === 'all' ? 'No swap requests yet' : `No ${filter} swaps yet`}
            </h2>
            <p className="mt-2 text-sm text-slate-600 max-w-md mx-auto">
              Browse members to find someone whose skills complement yours, then send your first
              swap request.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('browse')}
              className="mt-6 px-5 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors"
            >
              Browse people
            </button>
          </div>
        )}

        {!loading && !error && filtered.length > 0 && (
          <div className="space-y-4">
            {filtered.map((swap) => {
              const isIncoming = swap.toUserId === user.uid;
              const partnerName = isIncoming ? swap.fromUserName : swap.toUserName;
              const yourSkill = isIncoming ? swap.requestSkill : swap.offerSkill;
              const theirSkill = isIncoming ? swap.offerSkill : swap.requestSkill;
              const isBusy = busyId === swap.swapId;

              return (
                <article
                  key={swap.swapId}
                  className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6"
                >
                  <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mb-1.5">
                        <span className="font-medium text-slate-700">
                          {isIncoming ? 'Incoming request' : 'Sent request'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{formatTimestamp(swap.createdAt)}</span>
                      </div>
                      <h2 className="text-lg font-bold text-slate-950">{partnerName}</h2>
                    </div>
                    <StatusLabel status={swap.status} />
                  </div>

                  <div className="mt-4 py-3 px-4 bg-slate-50 border border-slate-100 rounded-xl flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
                    <span className="text-slate-600">
                      You teach <strong className="font-semibold text-slate-900">{yourSkill}</strong>
                    </span>
                    <ArrowLeftRight className="w-4 h-4 text-blue-700 shrink-0" aria-hidden="true" />
                    <span className="text-slate-600">
                      You learn <strong className="font-semibold text-slate-900">{theirSkill}</strong>
                    </span>
                  </div>

                  {swap.message && (
                    <p className="mt-4 text-sm text-slate-600 leading-relaxed">
                      “{swap.message}”
                    </p>
                  )}

                  {isIncoming && swap.status === 'pending' && (
                    <div className="mt-5 pt-4 border-t border-slate-100 flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleDecision(swap.swapId, 'accepted')}
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors disabled:opacity-60"
                      >
                        <Check className="w-4 h-4" aria-hidden="true" />
                        Accept
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleDecision(swap.swapId, 'rejected')}
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-slate-700 bg-white border border-slate-300 hover:border-red-300 hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors disabled:opacity-60"
                      >
                        <X className="w-4 h-4" aria-hidden="true" />
                        Reject
                      </button>
                    </div>
                  )}

                  {!isIncoming && swap.status === 'pending' && (
                    <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between gap-4">
                      <span className="text-xs text-slate-500">
                        Waiting for {partnerName} to respond.
                      </span>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleCancel(swap.swapId)}
                        className="text-xs font-semibold text-slate-600 hover:text-red-700 transition-colors disabled:opacity-60"
                      >
                        {isBusy ? 'Cancelling...' : 'Cancel request'}
                      </button>
                    </div>
                  )}

                  {swap.status === 'accepted' && (
                    <div className="mt-5 pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                      <span className="text-xs text-slate-500">
                        Swap accepted · Chat unlocked
                      </span>
                      <div className="flex flex-wrap items-center gap-2.5">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleDecision(swap.swapId, 'completed')}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-semibold text-slate-700 bg-white border border-slate-300 hover:border-blue-700 hover:text-blue-700 rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
                        >
                          <Check className="w-4 h-4" aria-hidden="true" />
                          {isBusy ? 'Updating...' : 'Mark completed'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setSessionsSwapId(swap.swapId)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-semibold text-slate-700 bg-white border border-slate-300 hover:border-blue-700 hover:text-blue-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
                        >
                          <Coins className="w-4 h-4" aria-hidden="true" />
                          Sessions
                        </button>
                        <button
                          type="button"
                          onClick={() => setActiveChatSwapId(swap.swapId)}
                          className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
                        >
                          <MessageSquare className="w-4 h-4" aria-hidden="true" />
                          Open chat
                        </button>
                      </div>
                    </div>
                  )}

                  {swap.status === 'completed' && (() => {
                    const submitted = myReviewsBySwap[swap.swapId];
                    return (
                      <div className="mt-5 pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                        {submitted ? (
                          <div className="inline-flex items-center gap-1.5 text-sm text-slate-700">
                            <Star className="w-4 h-4 fill-amber-400 text-amber-400 shrink-0" aria-hidden="true" />
                            <span>
                              You rated <strong className="font-semibold tabular-nums">{submitted.rating}/5</strong>
                            </span>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-500">
                            Swap completed · Share a rating and short review
                          </span>
                        )}

                        <div className="flex flex-wrap items-center gap-2.5">
                          {!submitted && (
                            <button
                              type="button"
                              onClick={() => setRatingSwapId(swap.swapId)}
                              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
                            >
                              <Star className="w-4 h-4" aria-hidden="true" />
                              Leave rating
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setSessionsSwapId(swap.swapId)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-semibold text-slate-700 bg-white border border-slate-300 hover:border-blue-700 hover:text-blue-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
                          >
                            <Coins className="w-4 h-4" aria-hidden="true" />
                            Sessions
                          </button>
                          <button
                            type="button"
                            onClick={() => setActiveChatSwapId(swap.swapId)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-semibold text-slate-700 bg-white border border-slate-300 hover:border-blue-700 hover:text-blue-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
                          >
                            <MessageSquare className="w-4 h-4" aria-hidden="true" />
                            Open chat
                          </button>
                        </div>
                      </div>
                    );
                  })()}
                </article>
              );
            })}
          </div>
        )}
      </div>

      {activeChatSwapId && (() => {
        const activeSwap = swaps.find(
          (s) =>
            s.swapId === activeChatSwapId &&
            (s.status === 'accepted' || s.status === 'completed')
        );
        if (!activeSwap) return null;
        const fallbackMyName =
          activeSwap.fromUserId === user.uid
            ? activeSwap.fromUserName
            : activeSwap.toUserName;
        return (
          <SwapChatPanel
            swap={activeSwap}
            currentUserId={user.uid}
            currentUserName={profile?.name || fallbackMyName}
            onClose={() => setActiveChatSwapId(null)}
          />
        );
      })()}

      {sessionsSwapId && (() => {
        const targetSwap = swaps.find(
          (s) =>
            s.swapId === sessionsSwapId &&
            (s.status === 'accepted' || s.status === 'completed')
        );
        if (!targetSwap) return null;
        const fallbackMyName =
          targetSwap.fromUserId === user.uid
            ? targetSwap.fromUserName
            : targetSwap.toUserName;
        return (
          <SwapSessionsPanel
            swap={targetSwap}
            currentUserId={user.uid}
            currentUserName={profile?.name || fallbackMyName}
            wallet={wallet}
            onClose={() => setSessionsSwapId(null)}
          />
        );
      })()}

      {ratingSwapId && (() => {
        const targetSwap = swaps.find(
          (s) => s.swapId === ratingSwapId && s.status === 'completed'
        );
        if (!targetSwap) return null;
        const fallbackMyName =
          targetSwap.fromUserId === user.uid
            ? targetSwap.fromUserName
            : targetSwap.toUserName;
        return (
          <RateSwapModal
            swap={targetSwap}
            currentUserId={user.uid}
            currentUserName={profile?.name || fallbackMyName}
            onClose={() => setRatingSwapId(null)}
            onSubmitted={(review) => {
              setMyReviewsBySwap((prev) => ({ ...prev, [review.swapId]: review }));
              setRatingSwapId(null);
            }}
          />
        );
      })()}
    </div>
  );
}
