import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { useForm } from 'react-hook-form';
import { Sprout, ArrowRight, AlertCircle } from 'lucide-react';

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState('');
  const { register, handleSubmit, formState: { isSubmitting } } = useForm();

  const onSubmit = async (data) => {
    setError('');
    try {
      await login(data.email, data.password);
      navigate('/');
    } catch (err) {
      setError(err.response?.data?.message || 'Login failed. Please try again.');
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-earth-100 via-growth-50 to-earth-50 flex items-center justify-center p-6 relative overflow-hidden">
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-20 left-10 w-72 h-72 bg-growth-200/20 rounded-full blur-3xl" />
        <div className="absolute bottom-20 right-10 w-96 h-96 bg-earth-200/20 rounded-full blur-3xl" />
      </div>

      <div className="w-full max-w-6xl relative z-10 grid lg:grid-cols-[1.3fr_1fr] gap-10 items-center">
        {/* Landing page */}
        <div className="animate-slide-down">
          <div className="inline-flex items-center justify-center w-16 h-16 bg-gradient-to-br from-growth-600 to-growth-700 rounded-3xl shadow-strong mb-6">
            <Sprout className="text-white" size={30} strokeWidth={2.5} />
          </div>
          <h1 className="text-4xl lg:text-5xl font-display font-bold text-gray-900 tracking-tight">Welcome to ILMDP</h1>
          <p className="text-xl text-earth-600 font-medium mt-2">Inclusive Leadership Model Digital Platform</p>
          <div className="mt-8 space-y-4 text-gray-700 leading-relaxed">
            <h2 className="font-display font-bold text-gray-900">About the Platform:</h2>
            <p>
              Recognizing the Gender and Youth inclusion gap in most agricultural association and cooperatives, the PROSSIVA
              program co-created the <b>Inclusive Leadership Model (ILM)</b> as a framework designed to improve inclusion and
              participation within agricultural association and cooperatives.
            </p>
            <p>
              This <b>Inclusive Leadership Model Digital Platform</b> is designed to promote Gender and Youth inclusion in
              associations and cooperatives by providing a practical, participatory method for associations and cooperatives
              to analyze their own group dynamics and build a more inclusive, effective, and sustainable leadership structure.
              The tool also allows researchers to assess, analyze, and facilitate gender and youth inclusiveness of existing
              and new agricultural associations and cooperatives.
            </p>
          </div>
          <div className="mt-8 grid grid-cols-3 gap-3 text-sm">
            {[['DIAGNOSE', 'Leadership Quality of Representation (LQoR) Tool'], ['DESIGN', 'Inclusive Leadership Model Canvas'], ['IMPROVE', 'Action Plan + Dashboard']].map(([k, v]) => (
              <div key={k} className="card p-4">
                <p className="font-display font-bold text-growth-700">{k}</p>
                <p className="text-xs text-earth-600 mt-1">{v}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="w-full max-w-md justify-self-center animate-scale-in">
        <h2 className="font-display font-bold text-2xl text-gray-900 mb-4 text-center">Sign in</h2>
        {/* Form */}
        <div className="card p-8 shadow-strong animate-slide-up" style={{ animationDelay: '100ms' }}>
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
            {error && (
              <div className="bg-red-50 border-2 border-red-200 text-red-700 px-4 py-3 rounded-xl text-sm flex items-start gap-3 animate-slide-down">
                <AlertCircle size={18} className="shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <div>
              <label className="label">Email address</label>
              <input
                type="email"
                className="input"
                placeholder="you@example.com"
                {...register('email', { required: true })}
              />
            </div>

            <div>
              <label className="label">Password</label>
              <input
                type="password"
                className="input"
                placeholder="••••••••"
                {...register('password', { required: true })}
              />
            </div>

            <div className="flex items-center justify-end">
              <Link to="/forgot-password" className="text-sm text-growth-600 hover:text-growth-700 font-semibold hover:underline transition-colors">
                Forgot password?
              </Link>
            </div>

            <button 
              type="submit" 
              className="btn-primary w-full py-3 text-base font-semibold group" 
              disabled={isSubmitting}
            >
              {isSubmitting ? (
                <span className="flex items-center gap-2">
                  <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  Signing in...
                </span>
              ) : (
                <span className="flex items-center gap-2">
                  Sign in
                  <ArrowRight size={18} className="group-hover:translate-x-1 transition-transform" />
                </span>
              )}
            </button>
          </form>
        </div>

        <p className="text-center text-xs text-earth-500 mt-8 font-medium">
          © {new Date().getFullYear()} ILMDP · Gender and Youth Inclusive Leadership Model (GY-ILM)
        </p>
        </div>
      </div>
    </div>
  );
}
