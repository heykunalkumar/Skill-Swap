import { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Coins, Lock, Plus, Star, X } from 'lucide-react';
import {
  collection,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, getFriendlyFirestoreMessage, handleFirestoreError, OperationType } from '../lib/firebase';
import { useAuth } from '../context/AuthContext';
import { LIMITS } from '../types';
import { formatTimestamp, normalizeSkill, sanitizeSkillList } from '../utils/matching';

export function ProfilePage({ onNavigate }) {
  const { user, profile, wallet, walletLoading, authReady, profileLoading, refreshProfile } =
    useAuth();
  const [name, setName] = useState('');
  const [bio, setBio] = useState('');
  const [skillsToTeach, setSkillsToTeach] = useState([]);
  const [skillsToLearn, setSkillsToLearn] = useState([]);
  const [teachInput, setTeachInput] = useState('');
  const [learnInput, setLearnInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [savedMessage, setSavedMessage] = useState('');
  const [reviews, setReviews] = useState([]);
  const [reviewsLoading, setReviewsLoading] = useState(false);

  useEffect(() => {
    if (profile) {
      setName(profile.name);
      setBio(profile.bio);
      setSkillsToTeach(profile.skillsToTeach);
      setSkillsToLearn(profile.skillsToLearn);
    }
  }, [profile]);

  const uid = user?.uid;

  useEffect(() => {
    if (!uid) {
      setReviews([]);
      return;
    }

    let active = true;
    const loadReviews = async () => {
      setReviewsLoading(true);
      const path = 'reviews';
      try {
        const snap = await getDocs(
          query(
            collection(db, path),
            where('rating', 'in', [1, 2, 3, 4, 5]),
            limit(200)
          )
        );
        if (!active) return;
        const mine = snap.docs
          .map((d) => {
            const data = d.data();
            return {
              reviewId: typeof data.reviewId === 'string' ? data.reviewId : d.id,
              swapId: typeof data.swapId === 'string' ? data.swapId : '',
              reviewerId: typeof data.reviewerId === 'string' ? data.reviewerId : '',
              reviewerName: typeof data.reviewerName === 'string' ? data.reviewerName : 'Member',
              revieweeId: typeof data.revieweeId === 'string' ? data.revieweeId : '',
              rating: typeof data.rating === 'number' ? data.rating : 0,
              comment: typeof data.comment === 'string' ? data.comment : '',
              createdAt: data.createdAt ?? null,
            };
          })
          .filter((r) => r.revieweeId === uid)
          .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
        setReviews(mine);
      } catch (err) {
        try {
          handleFirestoreError(err, OperationType.LIST, path);
        } catch {
          // Logged via handleFirestoreError
        }
      } finally {
        if (active) setReviewsLoading(false);
      }
    };

    void loadReviews();
    return () => {
      active = false;
    };
  }, [uid]);

  const averageRating =
    reviews.length > 0
      ? reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length
      : null;

  if (!authReady || profileLoading) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div className="border border-slate-200 rounded-xl p-8 bg-white">
          <p className="text-sm text-slate-600">Loading your profile...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div className="border border-slate-200 rounded-2xl p-8 sm:p-10 bg-white text-center">
          <h1 className="text-2xl font-bold text-slate-950">Sign in to manage your profile</h1>
          <p className="mt-2 text-sm sm:text-base text-slate-600 max-w-md mx-auto">
            Create a free account to add your bio, skills you can teach, and skills you want to
            learn.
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

  const addSkill = (kind) => {
    setError('');
    setSavedMessage('');
    const raw = kind === 'teach' ? teachInput : learnInput;
    const cleaned = normalizeSkill(raw);
    if (!cleaned) return;

    if (kind === 'teach') {
      if (skillsToTeach.length >= LIMITS.SKILLS_ARRAY_MAX) {
        setError(`You can list up to ${LIMITS.SKILLS_ARRAY_MAX} skills to teach.`);
        return;
      }
      setSkillsToTeach((prev) => sanitizeSkillList([...prev, cleaned]));
      setTeachInput('');
    } else {
      if (skillsToLearn.length >= LIMITS.SKILLS_ARRAY_MAX) {
        setError(`You can list up to ${LIMITS.SKILLS_ARRAY_MAX} skills to learn.`);
        return;
      }
      setSkillsToLearn((prev) => sanitizeSkillList([...prev, cleaned]));
      setLearnInput('');
    }
  };

  const handleSkillKeyDown = (e, kind) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      addSkill(kind);
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setError('');
    setSavedMessage('');

    const cleanName = name.trim().slice(0, LIMITS.NAME_MAX);
    const cleanBio = bio.trim().slice(0, LIMITS.BIO_MAX);

    const nextTeach = sanitizeSkillList(
      teachInput.trim() ? [...skillsToTeach, teachInput] : skillsToTeach
    );
    const nextLearn = sanitizeSkillList(
      learnInput.trim() ? [...skillsToLearn, learnInput] : skillsToLearn
    );

    if (cleanName.length < LIMITS.NAME_MIN) {
      setError('Please enter your name before saving.');
      return;
    }

    setSaving(true);
    const profilePath = `profiles/${user.uid}`;
    try {
      const ref = doc(db, 'profiles', user.uid);
      if (profile) {
        await updateDoc(ref, {
          name: cleanName,
          bio: cleanBio,
          skillsToTeach: nextTeach,
          skillsToLearn: nextLearn,
          isListed: true,
          updatedAt: serverTimestamp(),
        });
      } else {
        const now = serverTimestamp();
        await setDoc(ref, {
          userId: user.uid,
          name: cleanName,
          bio: cleanBio,
          skillsToTeach: nextTeach,
          skillsToLearn: nextLearn,
          isListed: true,
          createdAt: now,
          updatedAt: now,
        });
      }

      setSkillsToTeach(nextTeach);
      setSkillsToLearn(nextLearn);
      setTeachInput('');
      setLearnInput('');
      await refreshProfile();
      setSavedMessage('Your profile has been saved.');
    } catch (err) {
      setError(getFriendlyFirestoreMessage(err));
      try {
        handleFirestoreError(err, profile ? OperationType.UPDATE : OperationType.CREATE, profilePath);
      } catch {
        // Logged via handleFirestoreError
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="bg-slate-50 min-h-[calc(100vh-140px)] py-10 sm:py-14">
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="mb-8 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-950">
              Your profile
            </h1>
            <p className="mt-1.5 text-sm sm:text-base text-slate-600">
              Tell others what you can teach and what you want to learn. Only you can edit this
              page.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('browse')}
            className="self-start sm:self-auto px-4 py-2 text-sm font-medium text-blue-700 hover:text-blue-800 hover:bg-blue-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            Find matches
          </button>
        </div>

        <form onSubmit={handleSave} className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-6">
          {error && (
            <div
              role="alert"
              className="flex items-start gap-2.5 p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800"
            >
              <AlertCircle className="w-4 h-4 text-red-700 mt-0.5 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          {savedMessage && (
            <div
              role="status"
              className="flex items-center gap-2.5 p-3.5 rounded-lg bg-blue-50 border border-blue-200 text-sm text-blue-900"
            >
              <CheckCircle2 className="w-4 h-4 text-blue-700 shrink-0" aria-hidden="true" />
              <span>{savedMessage}</span>
            </div>
          )}

          {/* Name */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="profile-name" className="text-sm font-semibold text-slate-900">
                Display name
              </label>
              <span className="text-xs text-slate-400 tabular-nums">
                {name.length}/{LIMITS.NAME_MAX}
              </span>
            </div>
            <input
              id="profile-name"
              type="text"
              required
              maxLength={LIMITS.NAME_MAX}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Your name"
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none"
            />
          </div>

          {/* Short Bio */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="profile-bio" className="text-sm font-semibold text-slate-900">
                Short bio
              </label>
              <span className="text-xs text-slate-400 tabular-nums">
                {bio.length}/{LIMITS.BIO_MAX}
              </span>
            </div>
            <textarea
              id="profile-bio"
              rows={3}
              maxLength={LIMITS.BIO_MAX}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Share a sentence about your background and what kind of skill swap works best for you."
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none resize-none"
            />
          </div>

          {/* Skills I can teach */}
          <div className="pt-2 border-t border-slate-100">
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="skill-teach-input" className="text-sm font-semibold text-slate-900">
                Skills I can teach
              </label>
              <span className="text-xs text-slate-400 tabular-nums">
                {skillsToTeach.length}/{LIMITS.SKILLS_ARRAY_MAX}
              </span>
            </div>
            <div className="flex gap-2">
              <input
                id="skill-teach-input"
                type="text"
                maxLength={LIMITS.SKILL_MAX}
                value={teachInput}
                onChange={(e) => setTeachInput(e.target.value)}
                onKeyDown={(e) => handleSkillKeyDown(e, 'teach')}
                placeholder="e.g., Photoshop, Excel, Guitar"
                className="flex-1 px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => addSkill('teach')}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                Add
              </button>
            </div>

            {skillsToTeach.length > 0 ? (
              <div className="mt-3 flex flex-wrap gap-2">
                {skillsToTeach.map((skill) => (
                  <span
                    key={skill}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium text-blue-900 bg-blue-50 border border-blue-200 rounded-md"
                  >
                    {skill}
                    <button
                      type="button"
                      onClick={() => setSkillsToTeach((prev) => prev.filter((s) => s !== skill))}
                      aria-label={`Remove ${skill}`}
                      className="text-blue-600 hover:text-blue-900"
                    >
                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </span>
                ))}
              </div>
            ) : (
              <p className="mt-2.5 text-xs text-slate-500">
                Add at least one skill you can teach so others can match with you.
              </p>
            )}
          </div>

          {/* Skills I want to learn */}
          <div className="pt-2 border-t border-slate-100">
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="skill-learn-input" className="text-sm font-semibold text-slate-900">
                Skills I want to learn
              </label>
              <span className="text-xs text-slate-400 tabular-nums">
                {skillsToLearn.length}/{LIMITS.SKILLS_ARRAY_MAX}
              </span>
            </div>
            <div className="flex gap-2">
              <input
                id="skill-learn-input"
                type="text"
                maxLength={LIMITS.SKILL_MAX}
                value={learnInput}
                onChange={(e) => setLearnInput(e.target.value)}
                onKeyDown={(e) => handleSkillKeyDown(e, 'learn')}
                placeholder="e.g., Python, Spanish, Video Editing"
                className="flex-1 px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => addSkill('learn')}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                Add
              </button>
            </div>

            {skillsToLearn.length > 0 ? (
              <div className="mt-3 flex flex-wrap gap-2">
                {skillsToLearn.map((skill) => (
                  <span
                    key={skill}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium text-slate-800 bg-slate-100 border border-slate-200 rounded-md"
                  >
                    {skill}
                    <button
                      type="button"
                      onClick={() => setSkillsToLearn((prev) => prev.filter((s) => s !== skill))}
                      aria-label={`Remove ${skill}`}
                      className="text-slate-500 hover:text-slate-900"
                    >
                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </span>
                ))}
              </div>
            ) : (
              <p className="mt-2.5 text-xs text-slate-500">
                List skills you want to learn so we can highlight mutual matches on Browse.
              </p>
            )}
          </div>

          <div className="pt-4 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <button
              type="submit"
              disabled={saving}
              className="px-6 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors disabled:opacity-60"
            >
              {saving ? 'Saving...' : 'Save profile'}
            </button>
            <span className="text-xs text-slate-500">
              Your profile appears on Browse without your email.
            </span>
          </div>
        </form>

        {/* Private account email card */}
        <div className="mt-6 bg-white border border-slate-200 rounded-2xl p-6 flex items-start gap-3">
          <Lock className="w-5 h-5 text-blue-700 mt-0.5 shrink-0" aria-hidden="true" />
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Private account email</h2>
            <p className="mt-1 text-sm text-slate-700 break-all">{user.email}</p>
            <p className="mt-1 text-xs text-slate-500">
              Only visible to you. Other Skill Swap members never see your email address.
            </p>
          </div>
        </div>

        {/* Private credit balance card */}
        <section className="mt-6 bg-white border border-slate-200 rounded-2xl p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <Coins className="w-5 h-5 text-blue-700 mt-0.5 shrink-0" aria-hidden="true" />
              <div>
                <h2 className="text-sm font-semibold text-slate-900">Credit balance</h2>
                <p className="mt-1 text-xs text-slate-500">
                  New members start with 2 credits. Teaching 1 session earns 1 credit and learning
                  1 session costs 1 credit after the learner confirms.
                </p>
              </div>
            </div>
            <div className="text-right shrink-0">
              <p className="text-2xl font-bold text-slate-950 tabular-nums">
                {walletLoading ? '—' : (wallet?.balance ?? 2)}
              </p>
              <p className="text-xs text-slate-500 tabular-nums">
                Earned {wallet?.earnedTotal ?? 0} · Spent {wallet?.spentTotal ?? 0}
              </p>
            </div>
          </div>
        </section>

        {/* Ratings & reviews summary */}
        <section className="mt-6 bg-white border border-slate-200 rounded-2xl p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
            <h2 className="text-base font-bold text-slate-950">Ratings &amp; reviews</h2>
            {averageRating !== null ? (
              <div className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-900 tabular-nums">
                <Star className="w-4 h-4 fill-amber-400 text-amber-400 shrink-0" aria-hidden="true" />
                <span>{averageRating.toFixed(1)}</span>
                <span className="text-xs font-normal text-slate-500">
                  ({reviews.length} {reviews.length === 1 ? 'review' : 'reviews'})
                </span>
              </div>
            ) : (
              <span className="text-xs text-slate-500">No ratings yet</span>
            )}
          </div>

          {reviewsLoading && (
            <p className="mt-4 text-sm text-slate-500">Loading reviews...</p>
          )}

          {!reviewsLoading && reviews.length === 0 && (
            <p className="mt-4 text-sm text-slate-600">
              Reviews from partners will appear here after you complete a skill swap.
            </p>
          )}

          {!reviewsLoading && reviews.length > 0 && (
            <ul className="mt-4 divide-y divide-slate-100">
              {reviews.map((rev) => (
                <li key={rev.reviewId} className="py-4 first:pt-1 last:pb-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-slate-900">
                      {rev.reviewerName}
                    </span>
                    <div className="inline-flex items-center gap-2 text-xs text-slate-500 tabular-nums">
                      <span className="inline-flex items-center gap-1 font-semibold text-slate-800">
                        <Star
                          className="w-3.5 h-3.5 fill-amber-400 text-amber-400 shrink-0"
                          aria-hidden="true"
                        />
                        {rev.rating}/5
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{formatTimestamp(rev.createdAt)}</span>
                    </div>
                  </div>
                  {rev.comment && (
                    <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
                      {rev.comment}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
