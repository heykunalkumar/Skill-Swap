import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeftRight,
  CheckCircle2,
  Search,
  Send,
  Star,
  X,
} from 'lucide-react';
import {
  collection,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { db, getFriendlyFirestoreMessage, handleFirestoreError, OperationType } from '../lib/firebase';
import { useAuth } from '../context/AuthContext';
import { LIMITS } from '../types';
import { computeSkillMatch, getInitials, skillKey } from '../utils/matching';

function parseProfile(id, data) {
  return {
    userId: typeof data.userId === 'string' ? data.userId : id,
    name: typeof data.name === 'string' ? data.name : 'Member',
    bio: typeof data.bio === 'string' ? data.bio : '',
    skillsToTeach: Array.isArray(data.skillsToTeach)
      ? data.skillsToTeach.filter((s) => typeof s === 'string')
      : [],
    skillsToLearn: Array.isArray(data.skillsToLearn)
      ? data.skillsToLearn.filter((s) => typeof s === 'string')
      : [],
    isListed: Boolean(data.isListed),
    createdAt: data.createdAt ?? null,
    updatedAt: data.updatedAt ?? null,
  };
}

export function BrowsePage({ onNavigate }) {
  const { user, profile } = useAuth();
  const [profiles, setProfiles] = useState([]);
  const [ratingsMap, setRatingsMap] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');

  const [selectedTarget, setSelectedTarget] = useState(null);
  const [offerSkill, setOfferSkill] = useState('');
  const [requestSkill, setRequestSkill] = useState('');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [modalError, setModalError] = useState('');
  const [toastSuccess, setToastSuccess] = useState('');

  useEffect(() => {
    let active = true;
    const loadProfiles = async () => {
      setLoading(true);
      setError('');
      const path = 'profiles';
      try {
        const q = query(
          collection(db, path),
          where('isListed', '==', true),
          limit(50)
        );
        const snap = await getDocs(q);
        if (!active) return;
        const rows = snap.docs.map((d) => parseProfile(d.id, d.data()));
        setProfiles(rows);

        try {
          const revSnap = await getDocs(
            query(
              collection(db, 'reviews'),
              where('rating', 'in', [1, 2, 3, 4, 5]),
              limit(200)
            )
          );
          if (active) {
            const totals = {};
            for (const docSnap of revSnap.docs) {
              const data = docSnap.data();
              const revieweeId = typeof data.revieweeId === 'string' ? data.revieweeId : '';
              const rating = typeof data.rating === 'number' ? data.rating : 0;
              if (!revieweeId || rating < 1 || rating > 5) continue;
              if (!totals[revieweeId]) totals[revieweeId] = { sum: 0, count: 0 };
              totals[revieweeId].sum += rating;
              totals[revieweeId].count += 1;
            }
            const nextMap = {};
            for (const [id, entry] of Object.entries(totals)) {
              nextMap[id] = {
                average: entry.sum / entry.count,
                count: entry.count,
              };
            }
            setRatingsMap(nextMap);
          }
        } catch (revErr) {
          console.error('Failed to load ratings summary:', revErr);
        }
      } catch (err) {
        if (!active) return;
        setError(getFriendlyFirestoreMessage(err));
        try {
          handleFirestoreError(err, OperationType.LIST, path);
        } catch {
          // Logged via handleFirestoreError
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    void loadProfiles();
    return () => {
      active = false;
    };
  }, []);

  const enriched = useMemo(() => {
    const queryLower = search.trim().toLowerCase();

    return profiles
      .filter((item) => item.userId !== user?.uid)
      .map((item) => ({
        item,
        match: computeSkillMatch(profile, item),
      }))
      .filter(({ item, match }) => {
        if (filter === 'matches' && !match.isMutual) return false;
        if (!queryLower) return true;
        const inTeach = item.skillsToTeach.some((s) => s.toLowerCase().includes(queryLower));
        const inLearn = item.skillsToLearn.some((s) => s.toLowerCase().includes(queryLower));
        const inName = item.name.toLowerCase().includes(queryLower);
        const inBio = item.bio.toLowerCase().includes(queryLower);
        return inTeach || inLearn || inName || inBio;
      })
      .sort((a, b) => {
        if (a.match.isMutual !== b.match.isMutual) return a.match.isMutual ? -1 : 1;
        const aPartial =
          a.match.theyTeachYouWant.length + a.match.youTeachTheyWant.length;
        const bPartial =
          b.match.theyTeachYouWant.length + b.match.youTeachTheyWant.length;
        if (aPartial !== bPartial) return bPartial - aPartial;
        return a.item.name.localeCompare(b.item.name);
      });
  }, [profiles, user?.uid, profile, search, filter]);

  const mutualCount = useMemo(
    () =>
      profiles.filter(
        (item) => item.userId !== user?.uid && computeSkillMatch(profile, item).isMutual
      ).length,
    [profiles, user?.uid, profile]
  );

  const openRequestModal = (target, match) => {
    if (!user) {
      onNavigate('auth', 'signup');
      return;
    }
    setModalError('');
    setToastSuccess('');
    setOfferSkill(match.youTeachTheyWant[0] || profile?.skillsToTeach[0] || '');
    setRequestSkill(match.theyTeachYouWant[0] || target.skillsToTeach[0] || '');
    setNote('');
    setSelectedTarget({ target, match });
  };

  const handleSendRequest = async (e) => {
    e.preventDefault();
    if (!user || !selectedTarget) return;
    if (!profile) {
      setModalError('Please complete and save your profile before sending a swap request.');
      return;
    }

    const cleanOffer = offerSkill.trim().slice(0, LIMITS.SKILL_MAX);
    const cleanRequest = requestSkill.trim().slice(0, LIMITS.SKILL_MAX);
    const cleanNote = note.trim().slice(0, LIMITS.MESSAGE_MAX);

    if (!cleanOffer || !cleanRequest) {
      setModalError('Please enter both the skill you offer and the skill you want to learn.');
      return;
    }

    setSubmitting(true);
    setModalError('');
    const newRef = doc(collection(db, 'swaps'));
    const path = `swaps/${newRef.id}`;

    try {
      const now = serverTimestamp();
      await setDoc(newRef, {
        swapId: newRef.id,
        fromUserId: user.uid,
        fromUserName: profile.name.slice(0, LIMITS.NAME_MAX),
        toUserId: selectedTarget.target.userId,
        toUserName: selectedTarget.target.name.slice(0, LIMITS.NAME_MAX),
        offerSkill: cleanOffer,
        requestSkill: cleanRequest,
        message: cleanNote,
        status: 'pending',
        participants: [user.uid, selectedTarget.target.userId],
        createdAt: now,
        updatedAt: now,
      });

      const partnerName = selectedTarget.target.name;
      setSelectedTarget(null);
      setToastSuccess(`Swap request sent to ${partnerName}. Check status on My Swaps.`);
    } catch (err) {
      setModalError(getFriendlyFirestoreMessage(err));
      try {
        handleFirestoreError(err, OperationType.CREATE, path);
      } catch {
        // Logged via handleFirestoreError
      }
    } finally {
      setSubmitting(false);
    }
  };

  const mySkillsMissing =
    user && profile && (profile.skillsToTeach.length === 0 || profile.skillsToLearn.length === 0);

  return (
    <div className="bg-slate-50 min-h-[calc(100vh-140px)] py-10 sm:py-14">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4 mb-8">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-950">
              Browse skills
            </h1>
            <p className="mt-1.5 text-sm sm:text-base text-slate-600">
              Search members by skill. Mutual matches appear first and are highlighted in blue.
            </p>
          </div>
          {user && mutualCount > 0 && (
            <p className="text-sm font-medium text-blue-700 tabular-nums">
              {mutualCount} mutual {mutualCount === 1 ? 'match' : 'matches'} found
            </p>
          )}
        </div>

        {toastSuccess && (
          <div
            role="status"
            className="mb-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-4 rounded-xl bg-blue-50 border border-blue-200 text-sm text-blue-900"
          >
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-blue-700 shrink-0" aria-hidden="true" />
              <span>{toastSuccess}</span>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('swaps')}
              className="self-start sm:self-auto text-sm font-semibold text-blue-700 hover:underline whitespace-nowrap shrink-0"
            >
              View My Swaps
            </button>
          </div>
        )}

        {mySkillsMissing && (
          <div className="mb-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-4 rounded-xl bg-white border border-blue-200 text-sm text-slate-700">
            <span>
              Add the skills you can teach and want to learn on your profile so we can highlight
              mutual matches automatically.
            </span>
            <button
              type="button"
              onClick={() => onNavigate('profile')}
              className="self-start sm:self-auto px-4 py-2 text-sm font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              Complete profile
            </button>
          </div>
        )}

        <div className="mb-8 flex flex-col sm:flex-row gap-3 sm:items-center">
          <div className="relative flex-1">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by skill, e.g., Photoshop, Python, Guitar..."
              aria-label="Search people by skill"
              className="w-full pl-10 pr-4 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none"
            />
          </div>

          {user && (
            <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg self-start sm:self-auto shrink-0">
              <button
                type="button"
                onClick={() => setFilter('all')}
                className={`px-3.5 py-1.5 text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  filter === 'all'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                All people
              </button>
              <button
                type="button"
                onClick={() => setFilter('matches')}
                className={`px-3.5 py-1.5 text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  filter === 'matches'
                    ? 'bg-white text-blue-700 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Mutual matches
              </button>
            </div>
          )}
        </div>

        {loading && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3].map((idx) => (
              <div
                key={idx}
                className="bg-white border border-slate-200 rounded-2xl p-6 h-56 animate-pulse"
              />
            ))}
          </div>
        )}

        {!loading && error && (
          <div
            role="alert"
            className="bg-white border border-red-200 rounded-2xl p-8 text-center"
          >
            <AlertCircle className="w-7 h-7 text-red-700 mx-auto mb-3" aria-hidden="true" />
            <h2 className="text-base font-bold text-slate-900">Could not load members</h2>
            <p className="mt-1 text-sm text-slate-600">{error}</p>
          </div>
        )}

        {!loading && !error && enriched.length === 0 && (
          <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center">
            <h2 className="text-lg font-bold text-slate-900">
              {search.trim()
                ? 'No people match that search'
                : filter === 'matches'
                  ? 'No mutual matches yet'
                  : 'No other members listed yet'}
            </h2>
            <p className="mt-2 text-sm text-slate-600 max-w-md mx-auto">
              {search.trim()
                ? 'Try searching a broader skill name or clear your search to see everyone.'
                : filter === 'matches'
                  ? 'Add more skills you can teach and want to learn, or browse all members.'
                  : 'Invite a friend to join free and add their skills to make your first swap.'}
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              {search.trim() && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  className="px-4 py-2 text-sm font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors"
                >
                  Clear search
                </button>
              )}
              {filter === 'matches' && (
                <button
                  type="button"
                  onClick={() => setFilter('all')}
                  className="px-4 py-2 text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
                >
                  Show all people
                </button>
              )}
              {!user && (
                <button
                  type="button"
                  onClick={() => onNavigate('auth', 'signup')}
                  className="px-5 py-2 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors"
                >
                  Join Free
                </button>
              )}
            </div>
          </div>
        )}

        {!loading && !error && enriched.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {enriched.map(({ item, match }) => {
              const learnMatchKeys = new Set(match.theyTeachYouWant.map(skillKey));
              const teachMatchKeys = new Set(match.youTeachTheyWant.map(skillKey));

              return (
                <article
                  key={item.userId}
                  className={`flex flex-col rounded-2xl bg-white overflow-hidden transition-colors ${
                    match.isMutual
                      ? 'border-2 border-blue-600'
                      : 'border border-slate-200 hover:border-slate-300'
                  }`}
                >
                  {match.isMutual && (
                    <div className="bg-blue-50 border-b border-blue-100 px-5 py-2.5 flex items-center gap-2 text-xs font-semibold text-blue-800">
                      <ArrowLeftRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>
                        Mutual match · You teach {match.youTeachTheyWant[0]}, they teach{' '}
                        {match.theyTeachYouWant[0]}
                      </span>
                    </div>
                  )}

                  <div className="p-6 flex-1 flex flex-col">
                    <div className="flex items-center gap-3.5">
                      <div
                        className={`w-11 h-11 rounded-full flex items-center justify-center text-sm font-bold shrink-0 ${
                          match.isMutual
                            ? 'bg-blue-700 text-white'
                            : 'bg-slate-100 text-slate-700 border border-slate-200'
                        }`}
                        aria-hidden="true"
                      >
                        {getInitials(item.name)}
                      </div>
                      <div className="min-w-0">
                        <h2 className="text-base font-bold text-slate-950 truncate">
                          {item.name}
                        </h2>
                        {(() => {
                          const summary = ratingsMap[item.userId];
                          if (!summary) {
                            return <p className="text-xs text-slate-400">No ratings yet</p>;
                          }
                          return (
                            <p className="inline-flex items-center gap-1 text-xs font-medium text-slate-700 tabular-nums">
                              <Star
                                className="w-3.5 h-3.5 fill-amber-400 text-amber-400 shrink-0"
                                aria-hidden="true"
                              />
                              <span>{summary.average.toFixed(1)}</span>
                              <span className="text-slate-400">
                                ({summary.count} {summary.count === 1 ? 'review' : 'reviews'})
                              </span>
                            </p>
                          );
                        })()}
                        {!match.isMutual && match.theyTeachYouWant.length > 0 && (
                          <p className="text-xs font-medium text-blue-700 truncate">
                            Teaches {match.theyTeachYouWant[0]}
                          </p>
                        )}
                        {!match.isMutual &&
                          match.theyTeachYouWant.length === 0 &&
                          match.youTeachTheyWant.length > 0 && (
                            <p className="text-xs font-medium text-slate-600 truncate">
                              Wants to learn {match.youTeachTheyWant[0]}
                            </p>
                          )}
                      </div>
                    </div>

                    <p className="mt-4 text-sm text-slate-600 leading-relaxed line-clamp-3 min-h-[2.5rem]">
                      {item.bio || 'No bio added yet.'}
                    </p>

                    <div className="mt-5 space-y-3 pt-4 border-t border-slate-100">
                      <div>
                        <p className="text-xs font-medium text-slate-500 mb-1.5">Can teach</p>
                        {item.skillsToTeach.length > 0 ? (
                          <div className="flex flex-wrap gap-1.5">
                            {item.skillsToTeach.map((skill) => {
                              const isHit = learnMatchKeys.has(skillKey(skill));
                              return (
                                <span
                                  key={skill}
                                  className={`px-2.5 py-1 text-xs font-medium rounded-md ${
                                    isHit
                                      ? 'bg-blue-700 text-white'
                                      : 'bg-blue-50 text-blue-900'
                                  }`}
                                >
                                  {skill}
                                </span>
                              );
                            })}
                          </div>
                        ) : (
                          <p className="text-xs text-slate-400">Not listed yet</p>
                        )}
                      </div>

                      <div>
                        <p className="text-xs font-medium text-slate-500 mb-1.5">Wants to learn</p>
                        {item.skillsToLearn.length > 0 ? (
                          <div className="flex flex-wrap gap-1.5">
                            {item.skillsToLearn.map((skill) => {
                              const isHit = teachMatchKeys.has(skillKey(skill));
                              return (
                                <span
                                  key={skill}
                                  className={`px-2.5 py-1 text-xs font-medium rounded-md ${
                                    isHit
                                      ? 'bg-blue-100 text-blue-900 border border-blue-300'
                                      : 'bg-slate-100 text-slate-700'
                                  }`}
                                >
                                  {skill}
                                </span>
                              );
                            })}
                          </div>
                        ) : (
                          <p className="text-xs text-slate-400">Not listed yet</p>
                        )}
                      </div>
                    </div>

                    <div className="mt-6 pt-4">
                      <button
                        type="button"
                        onClick={() => openRequestModal(item, match)}
                        className={`w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-semibold rounded-lg transition-colors ${
                          match.isMutual
                            ? 'bg-blue-700 hover:bg-blue-800 text-white'
                            : 'bg-white border border-slate-300 hover:border-blue-700 hover:text-blue-700 text-slate-800'
                        }`}
                      >
                        <Send className="w-3.5 h-3.5" aria-hidden="true" />
                        {user ? 'Request Swap' : 'Join to Request'}
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {selectedTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="swap-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 backdrop-blur-[2px] px-4 py-8"
        >
          <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 p-6 sm:p-7 shadow-xl">
            <div className="flex items-start justify-between gap-4 mb-5">
              <div>
                <h2 id="swap-modal-title" className="text-lg font-bold text-slate-950">
                  Request a swap with {selectedTarget.target.name}
                </h2>
                <p className="mt-1 text-sm text-slate-600">
                  Propose what you will teach and what you want to learn.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedTarget(null)}
                aria-label="Close modal"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {modalError && (
              <div
                role="alert"
                className="mb-4 flex items-start gap-2 p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800"
              >
                <AlertCircle className="w-4 h-4 text-red-700 mt-0.5 shrink-0" aria-hidden="true" />
                <span>{modalError}</span>
              </div>
            )}

            <form onSubmit={handleSendRequest} className="space-y-4">
              <div>
                <label htmlFor="swap-offer" className="block text-sm font-medium text-slate-800 mb-1">
                  Skill you will teach
                </label>
                <input
                  id="swap-offer"
                  type="text"
                  required
                  maxLength={LIMITS.SKILL_MAX}
                  value={offerSkill}
                  onChange={(e) => setOfferSkill(e.target.value)}
                  placeholder="e.g., Python"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:border-blue-700 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="swap-request" className="block text-sm font-medium text-slate-800 mb-1">
                  Skill you want to learn
                </label>
                <input
                  id="swap-request"
                  type="text"
                  required
                  maxLength={LIMITS.SKILL_MAX}
                  value={requestSkill}
                  onChange={(e) => setRequestSkill(e.target.value)}
                  placeholder="e.g., Photoshop"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:border-blue-700 focus:outline-none"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label htmlFor="swap-note" className="text-sm font-medium text-slate-800">
                    Short note (optional)
                  </label>
                  <span className="text-xs text-slate-400 tabular-nums">
                    {note.length}/{LIMITS.MESSAGE_MAX}
                  </span>
                </div>
                <textarea
                  id="swap-note"
                  rows={3}
                  maxLength={LIMITS.MESSAGE_MAX}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Hi! Would you like to trade one session a week?"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:border-blue-700 focus:outline-none resize-none"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setSelectedTarget(null)}
                  className="px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors disabled:opacity-60"
                >
                  {submitting ? 'Sending...' : 'Send request'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
