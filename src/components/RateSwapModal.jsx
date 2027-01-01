import { useState } from 'react';
import { AlertCircle, Star, X } from 'lucide-react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import {
  db,
  getFriendlyFirestoreMessage,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import { LIMITS } from '../types';

export function RateSwapModal({
  swap,
  currentUserId,
  currentUserName,
  onClose,
  onSubmitted,
}) {
  const [rating, setRating] = useState(0);
  const [hovered, setHovered] = useState(0);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const isIncoming = swap.toUserId === currentUserId;
  const partnerId = isIncoming ? swap.fromUserId : swap.toUserId;
  const partnerName = isIncoming ? swap.fromUserName : swap.toUserName;

  const activeStars = hovered || rating;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (rating < 1 || rating > 5) {
      setError('Please choose a rating between 1 and 5 stars.');
      return;
    }

    const cleanComment = comment.trim().slice(0, LIMITS.REVIEW_COMMENT_MAX);
    const reviewId = `${swap.swapId}_${currentUserId}`;
    const path = `reviews/${reviewId}`;

    setSubmitting(true);
    try {
      await setDoc(doc(db, 'reviews', reviewId), {
        reviewId,
        swapId: swap.swapId,
        reviewerId: currentUserId,
        reviewerName: (currentUserName.trim() || 'Member').slice(0, LIMITS.NAME_MAX),
        revieweeId: partnerId,
        rating,
        comment: cleanComment,
        createdAt: serverTimestamp(),
      });

      onSubmitted({
        reviewId,
        swapId: swap.swapId,
        reviewerId: currentUserId,
        reviewerName: (currentUserName.trim() || 'Member').slice(0, LIMITS.NAME_MAX),
        revieweeId: partnerId,
        rating,
        comment: cleanComment,
        createdAt: null,
      });
    } catch (err) {
      setError(getFriendlyFirestoreMessage(err));
      try {
        handleFirestoreError(err, OperationType.CREATE, path);
      } catch {
        // Logged via handleFirestoreError
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="rate-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 backdrop-blur-[2px] px-4 py-8"
    >
      <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 p-6 sm:p-7 shadow-xl">
        <div className="flex items-start justify-between gap-4 mb-5">
          <div>
            <h2 id="rate-modal-title" className="text-lg font-bold text-slate-950">
              Rate your swap with {partnerName}
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Share a 1–5 star rating and an optional short review.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close rating modal"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-4 flex items-start gap-2 p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800"
          >
            <AlertCircle className="w-4 h-4 text-red-700 mt-0.5 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <span className="block text-sm font-medium text-slate-800 mb-2">Your rating</span>
            <div
              className="flex items-center gap-2"
              role="radiogroup"
              aria-label="Star rating from 1 to 5"
              onMouseLeave={() => setHovered(0)}
            >
              {[1, 2, 3, 4, 5].map((value) => {
                const filled = value <= activeStars;
                return (
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={rating === value}
                    aria-label={`${value} ${value === 1 ? 'star' : 'stars'}`}
                    onMouseEnter={() => setHovered(value)}
                    onClick={() => setRating(value)}
                    className="p-1.5 rounded-lg hover:bg-blue-50 transition-colors"
                  >
                    <Star
                      className={`w-7 h-7 transition-colors ${
                        filled ? 'fill-amber-400 text-amber-400' : 'text-slate-300'
                      }`}
                    />
                  </button>
                );
              })}
              {rating > 0 && (
                <span className="ml-2 text-sm font-semibold text-slate-700 tabular-nums">
                  {rating}/5
                </span>
              )}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label htmlFor="review-comment" className="text-sm font-medium text-slate-800">
                Short review (optional)
              </label>
              <span className="text-xs text-slate-400 tabular-nums">
                {comment.length}/{LIMITS.REVIEW_COMMENT_MAX}
              </span>
            </div>
            <textarea
              id="review-comment"
              rows={3}
              maxLength={LIMITS.REVIEW_COMMENT_MAX}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="How was learning with them?"
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:border-blue-700 focus:outline-none resize-none"
            />
          </div>

          <div className="pt-1 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || rating === 0}
              className="px-5 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors disabled:opacity-50"
            >
              {submitting ? 'Submitting...' : 'Submit rating'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
