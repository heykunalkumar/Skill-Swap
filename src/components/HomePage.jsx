import { ArrowRight, ArrowLeftRight } from 'lucide-react';
import { SafeImage } from './SafeImage';
import { useAuth } from '../context/AuthContext';

const EXAMPLE_SWAPS = [
  { teach: 'Photoshop', learn: 'Python', label: 'Design and coding' },
  { teach: 'Guitar', learn: 'Spanish', label: 'Music and language' },
  { teach: 'Excel', learn: 'Photography', label: 'Data and visual art' },
];

export function HomePage({ onNavigate }) {
  const { user } = useAuth();

  return (
    <div className="bg-white">
      {/* Hero Split */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-16 lg:pt-16 lg:pb-24">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center">
            <h1 className="text-[clamp(2.25rem,4.4vw,3.75rem)] font-extrabold tracking-tight text-slate-950 leading-[1.08] max-w-xl">
              Learn new skills by trading what you know.
            </h1>
            <p className="mt-5 text-base sm:text-lg text-slate-600 leading-relaxed max-w-lg">
              Skip expensive courses. Teach Photoshop while someone teaches you Python — completely
              free, directly between learners.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-4">
              {user ? (
                <button
                  type="button"
                  onClick={() => onNavigate('browse')}
                  className="inline-flex items-center justify-center gap-2 px-6 py-3 text-sm sm:text-base font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  Browse skills
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onNavigate('auth', 'signup')}
                  className="inline-flex items-center justify-center gap-2 px-6 py-3 text-sm sm:text-base font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  Join Free
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              )}
              <button
                type="button"
                onClick={() => onNavigate(user ? 'profile' : 'browse')}
                className="inline-flex items-center justify-center px-5 py-3 text-sm sm:text-base font-medium text-slate-700 hover:text-blue-700 transition-colors whitespace-nowrap shrink-0"
              >
                {user ? 'Edit your profile' : 'See who is teaching'}
              </button>
            </div>
            <p className="mt-6 text-xs sm:text-sm text-slate-500">
              Always free · No fees or payments · Email kept private
            </p>
          </div>

          <div className="lg:col-span-6">
            <div className="h-full min-h-[260px] sm:min-h-[340px] rounded-2xl overflow-hidden border border-slate-200 bg-slate-100">
              <SafeImage
                src="/src/assets/images/hero_skill_swap_1798726330744.jpg"
                alt="Two learners collaborating at a clean white desk with a laptop and cobalt blue notebook"
                fallbackLabel="Two peers trading design and coding skills"
                className="w-full h-full object-cover object-center"
              />
            </div>
          </div>
        </div>

        {/* Concrete Example Strip */}
        <div className="mt-14 pt-8 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-6">
          {EXAMPLE_SWAPS.map((pair) => (
            <div key={pair.teach} className="flex flex-col gap-1">
              <div className="flex items-center gap-2 text-base font-semibold text-slate-900">
                <span>{pair.teach}</span>
                <ArrowLeftRight className="w-4 h-4 text-blue-700 shrink-0" aria-hidden="true" />
                <span>{pair.learn}</span>
              </div>
              <p className="text-sm text-slate-500">{pair.label} · Free exchange</p>
            </div>
          ))}
        </div>
      </section>

      {/* How It Works — 3 Steps */}
      <section className="bg-slate-50 border-y border-slate-200 py-16 lg:py-24">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-xl">
            <h2 className="text-2xl sm:text-4xl font-bold tracking-tight text-slate-950">
              How it works in 3 simple steps
            </h2>
            <p className="mt-3 text-base text-slate-600 leading-relaxed">
              No subscriptions, no course fees. Just share what you know and connect with someone
              who wants to learn it.
            </p>
          </div>

          <div className="mt-12 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
            {/* Step 1 & 2 list */}
            <div className="lg:col-span-5 flex flex-col justify-between gap-8">
              <div className="pb-8 border-b border-slate-200">
                <span className="text-sm font-semibold text-blue-700 tabular-nums">01</span>
                <h3 className="mt-2 text-xl font-bold text-slate-900">List your skills</h3>
                <p className="mt-2 text-sm sm:text-base text-slate-600 leading-relaxed">
                  Create a free profile with a short bio, the skills you can teach, and the skills
                  you want to learn. Your email stays private.
                </p>
              </div>

              <div className="pb-8 border-b border-slate-200">
                <span className="text-sm font-semibold text-blue-700 tabular-nums">02</span>
                <h3 className="mt-2 text-xl font-bold text-slate-900">Spot mutual matches</h3>
                <p className="mt-2 text-sm sm:text-base text-slate-600 leading-relaxed">
                  Search the Browse page by skill. We automatically highlight mutual matches where
                  each person teaches what the other wants to learn.
                </p>
              </div>

              <div>
                <span className="text-sm font-semibold text-blue-700 tabular-nums">03</span>
                <h3 className="mt-2 text-xl font-bold text-slate-900">Send a swap request</h3>
                <p className="mt-2 text-sm sm:text-base text-slate-600 leading-relaxed">
                  Send a friendly request choosing what you offer and what you want to learn. They
                  can accept or reject right from My Swaps.
                </p>
              </div>
            </div>

            {/* Visual pairing for steps */}
            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-6">
              <div className="flex flex-col gap-3">
                <div className="aspect-[4/3] rounded-xl overflow-hidden border border-slate-200 bg-white">
                  <SafeImage
                    src="/src/assets/images/step_design_code_1798726330116.jpg"
                    alt="Laptop, drawing tablet with stylus, and deep blue notebook on a white desk"
                    fallbackLabel="Design and coding tools"
                    className="w-full h-full object-cover"
                  />
                </div>
                <p className="text-sm text-slate-600">
                  Add real-world skills like Photoshop, Python, Excel, or guitar.
                </p>
              </div>

              <div className="flex flex-col gap-3 sm:mt-10">
                <div className="aspect-[4/3] rounded-xl overflow-hidden border border-slate-200 bg-white">
                  <SafeImage
                    src="/src/assets/images/step_peer_learning_1798726331116.jpg"
                    alt="Two people learning together from a tablet in a bright modern library"
                    fallbackLabel="Direct peer learning"
                    className="w-full h-full object-cover"
                  />
                </div>
                <p className="text-sm text-slate-600">
                  Accept a request and learn directly at your own pace.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Bottom CTA */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-16 lg:py-24">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-6 border border-slate-200 bg-white rounded-2xl p-8 sm:p-10">
          <div className="max-w-xl">
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-950">
              Ready to swap your first skill?
            </h2>
            <p className="mt-2 text-sm sm:text-base text-slate-600">
              Join free in under a minute. Add what you know and discover people ready to learn
              with you.
            </p>
          </div>
          <div className="shrink-0">
            <button
              type="button"
              onClick={() => onNavigate(user ? 'browse' : 'auth', 'signup')}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 text-sm sm:text-base font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              {user ? 'Explore Browse' : 'Join Free'}
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
