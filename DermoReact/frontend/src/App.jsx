import { useState, useRef } from 'react';
import { signInWithGoogle } from './firebase.js';
import { CameraIcon, BoltIcon, MagnifyingGlassPlusIcon, ViewfinderCircleIcon, ChartPieIcon, WrenchScrewdriverIcon, PlusCircleIcon, ArrowsRightLeftIcon, UserCircleIcon, EnvelopeIcon, LockClosedIcon, FingerPrintIcon, SparklesIcon, CheckBadgeIcon, QuestionMarkCircleIcon } from '@heroicons/react/24/solid';

export default function App() {
  const API_BASE = import.meta.env.VITE_API_URL || '';
  
  // Navigation & Auth State
  const [currentView, setCurrentView] = useState('landing');
  const [helpSubView, setHelpSubView] = useState('guide'); // 'guide' or 'diseases'
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [userProfile, setUserProfile] = useState({ name: '', email: '' });
  const [authMode, setAuthMode] = useState('login'); // 'login' or 'signup'
  const [isAppLoading, setIsAppLoading] = useState(false);
  
  // Refs for scrolling
  const uploadSectionRef = useRef(null);

  // Core App State
  const [selectedImage, setSelectedImage] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [results, setResults] = useState(null);

  // Holistic Risk Profile State
  const [riskProfile, setRiskProfile] = useState({ 
    age: '', 
    gender: 'Not specified', 
    skinType: 'Type II', 
    sunExposure: 'Moderate', 
    occupation: 'Indoor', 
    alcoholUse: 'None', 
    skinConditionHistory: '', 
    currentMedications: '', 
    familyHistory: false, 
    smokingHistory: false, 
    immunocompromised: false, 
    usesSunscreen: true, 
    frequentOutdoors: false,
    pastSunburns: 'None',
    vitaminD: false,
    protectiveClothing: 'Sometimes',
    highUVArea: false
  });
  const [riskScore, setRiskScore] = useState(null);
  const [showRisk, setShowRisk] = useState(false);

  // Comparison State
  const [compareImage1, setCompareImage1] = useState(null);
  const [comparePreview1, setComparePreview1] = useState(null);
  const [compareImage2, setCompareImage2] = useState(null);
  const [comparePreview2, setComparePreview2] = useState(null);
  const [isComparing, setIsComparing] = useState(false);
  const [compareResults, setCompareResults] = useState(null);
  const [contactForm, setContactForm] = useState({ name: '', email: '', message: '' });
  
  // History State
  const [history, setHistory] = useState(() => {
    const saved = localStorage.getItem('dermoHistory');
    return saved ? JSON.parse(saved) : [];
  });



  const handleImageChange = (e) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      setSelectedImage(file);
      setPreviewUrl(URL.createObjectURL(file));
      setResults(null);
    }
  };

  const handleAnalyze = async () => {
    if (!selectedImage) return;
    setIsAnalyzing(true);
    
    const formData = new FormData();
    formData.append('file', selectedImage);

    try {
      const response = await fetch(`${API_BASE}/api/predict`, {
        method: 'POST',
        body: formData,
      });
      const data = await response.json();
      setResults(data);
      
      // Save history
      const newHistoryItem = {
        date: new Date().toISOString(),
        prediction: data.predictions[0].label,
        confidence: data.predictions[0].confidence,
        severity: data.diagnostics.severity
      };
      setHistory(prev => {
        const updated = [newHistoryItem, ...prev].slice(0, 50); // Keep last 50
        localStorage.setItem('dermoHistory', JSON.stringify(updated));
        return updated;
      });
      
    } catch (error) {
      console.error('Error analyzing image:', error);
      alert('Failed to connect to backend API.');
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleCompareImage1Change = (e) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      setCompareImage1(file);
      setComparePreview1(URL.createObjectURL(file));
      setCompareResults(null);
    }
  };

  const handleCompareImage2Change = (e) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      setCompareImage2(file);
      setComparePreview2(URL.createObjectURL(file));
      setCompareResults(null);
    }
  };

  const handleCompare = async () => {
    if (!compareImage1 || !compareImage2) return;
    setIsComparing(true);
    
    const formData = new FormData();
    formData.append('file1', compareImage1);
    formData.append('file2', compareImage2);

    try {
      const response = await fetch(`${API_BASE}/api/compare`, {
        method: 'POST',
        body: formData,
      });
      const data = await response.json();
      setCompareResults(data);
    } catch (error) {
      console.error('Error comparing images:', error);
      alert('Failed to connect to backend compare API.');
    } finally {
      setIsComparing(false);
    }
  };

  const handleAuthSubmit = (e) => {
    e.preventDefault();
    setIsAppLoading(true);
    // Simulate API call for login/signup
    setTimeout(() => {
      setIsAuthenticated(true);
      setIsAppLoading(false);
      setCurrentView('home');
    }, 1500);
  };

  const handleGoogleLoginSuccess = async () => {
    try {
      const result = await signInWithGoogle();
      const user = result.user;
      setUserProfile({
        name: user.displayName || 'Google User',
        email: user.email || '',
        picture: user.photoURL || null,
      });
      setIsAppLoading(true);
      setTimeout(() => {
        setIsAuthenticated(true);
        setIsAppLoading(false);
        setCurrentView('home');
      }, 1200);
    } catch (err) {
      console.error('Google Sign-In error:', err);
      alert('Google Sign-In failed. Please try again.');
    }
  };

  const calculateRiskProfile = (e) => {
    if (e) e.preventDefault();
    let score = 0;
    const age = parseInt(riskProfile.age) || 30;
    if (age > 50) score += 25;
    else if (age > 35) score += 15;
    else score += 5;
    const skinScores = { 'Type I': 20, 'Type II': 15, 'Type III': 10, 'Type IV': 6, 'Type V': 3, 'Type VI': 2 };
    score += skinScores[riskProfile.skinType] || 10;
    const sunScores = { 'Minimal': 5, 'Moderate': 15, 'High': 25, 'Extreme': 35 };
    score += sunScores[riskProfile.sunExposure] || 15;
    if (riskProfile.familyHistory) score += 20;
    if (riskProfile.smokingHistory) score += 10;
    if (riskProfile.immunocompromised) score += 15;
    
    // Additional Factors
    const sunburnScores = { 'None': 0, '1-2': 10, '3-5': 20, '6+': 30 };
    score += sunburnScores[riskProfile.pastSunburns] || 0;
    if (riskProfile.highUVArea) score += 15;
    if (riskProfile.frequentOutdoors) score += 15;
    if (!riskProfile.usesSunscreen) score += 20;
    if (riskProfile.protectiveClothing === 'Never') score += 15;
    if (riskProfile.protectiveClothing === 'Sometimes') score += 7;
    if (!riskProfile.vitaminD) score += 5;

    if (results) score += Math.round((1 - results.predictions[0].confidence) * 10);
    setRiskScore(Math.min(score, 100));
    setShowRisk(true);
  };

  const scrollToUpload = () => {
    if (uploadSectionRef.current) {
      uploadSectionRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    } else {
      setCurrentView('home');
      setTimeout(() => {
        uploadSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 100);
    }
  };

  return (
    <div className="min-h-screen text-slate-100 flex flex-col items-center justify-between pb-10 relative overflow-hidden">
      
      {/* Abstract Background Elements */}
      <div className="absolute top-0 left-0 w-full h-full overflow-hidden -z-10 pointer-events-none">
        <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-blue-600/20 rounded-full blur-[120px]" />
        <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-indigo-600/20 rounded-full blur-[120px]" />
      </div>

      {/* Header Navigation - Only show if authenticated */}
      {isAuthenticated && (
      <header className="w-full max-w-7xl mx-auto px-6 py-6 flex items-center justify-between z-10 animate-in fade-in slide-in-from-top-4">
        <div className="flex items-center gap-3">
          <svg className="w-8 h-8 text-blue-400" viewBox="0 0 24 24" fill="currentColor">
            <path d="M12 2L2 22h4l6-12 6 12h4L12 2z" />
          </svg>
          <span className="text-xl font-bold tracking-widest uppercase text-white">AI Medical</span>
        </div>
        
        <nav className="hidden md:flex items-center gap-8 text-sm font-medium text-slate-300">
          <button onClick={() => setCurrentView('home')} className={`transition-colors ${currentView === 'home' ? 'text-white border-b-2 border-blue-400 pb-1' : 'hover:text-blue-300'}`}>Home</button>
          <button onClick={() => { setCurrentView('disease-detection'); }} className={`transition-colors ${currentView === 'disease-detection' ? 'text-white border-b-2 border-blue-400 pb-1' : 'hover:text-blue-300'}`}>Diagnosis</button>
          <button onClick={() => { setCurrentView('analytics'); }} className={`transition-colors ${currentView === 'analytics' ? 'text-white border-b-2 border-blue-400 pb-1' : 'hover:text-blue-300'}`}>Analytics</button>
          <button onClick={() => { setCurrentView('compare'); }} className={`transition-colors ${currentView === 'compare' ? 'text-white border-b-2 border-blue-400 pb-1' : 'hover:text-blue-300'}`}>Compare</button>
          <button onClick={() => { setCurrentView('advanced'); }} className={`transition-colors ${currentView === 'advanced' ? 'text-white border-b-2 border-blue-400 pb-1' : 'hover:text-blue-300'}`}>Advanced</button>
          <button onClick={() => { setCurrentView('help'); }} className={`transition-colors ${currentView === 'help' ? 'text-white border-b-2 border-blue-400 pb-1' : 'hover:text-blue-300'}`}>Help</button>
          <button onClick={() => { setCurrentView('contact'); }} className={`transition-colors ${currentView === 'contact' ? 'text-white border-b-2 border-blue-400 pb-1' : 'hover:text-blue-300'}`}>Contact</button>
        </nav>

        <div className="flex items-center gap-4">
          <div className="hidden sm:flex items-center gap-2 text-slate-400 text-sm border border-slate-700 rounded-full px-4 py-1.5 bg-slate-800/50">
             {userProfile.picture
               ? <img src={userProfile.picture} alt="avatar" className="w-5 h-5 rounded-full object-cover ring-1 ring-blue-400" />
               : <UserCircleIcon className="w-5 h-5 text-blue-400" />
             }
             <span className="truncate max-w-[100px]">{userProfile.name || 'User'}</span>
          </div>
          <button onClick={() => { setIsAuthenticated(false); setCurrentView('landing'); }} className="text-sm text-slate-400 hover:text-white transition-colors">
            Logout
          </button>
        </div>
      </header>
      )}

      {/* Main Content & Hero */}
      <main className="w-full max-w-7xl mx-auto px-6 flex-1 flex flex-col justify-center relative mt-12 mb-20 z-10">
        
        {/* Loading Overlay */}
        {isAppLoading && (
           <div className="absolute inset-0 z-50 flex items-center justify-center bg-[#070b19] animate-in fade-in duration-300">
              <div className="flex flex-col items-center">
                 <div className="relative w-24 h-24 flex items-center justify-center mb-6">
                    <div className="absolute inset-0 border-4 border-blue-500/20 rounded-full" />
                    <div className="absolute inset-0 border-4 border-blue-500 rounded-full border-t-transparent animate-spin" />
                    <BoltIcon className="w-8 h-8 text-blue-400 animate-pulse" />
                 </div>
                 <h2 className="text-2xl font-bold text-white tracking-widest uppercase mb-2">Authenticating</h2>
                 <p className="text-blue-400/60 font-mono text-sm">Establishing secure connection...</p>
              </div>
           </div>
        )}

        {/* --- Phase 3: Landing & Auth View --- */}
        {currentView === 'landing' && !isAppLoading && (
           <div className="grid grid-cols-1 lg:grid-cols-2 gap-16 items-center min-h-[70vh] animate-in fade-in slide-in-from-bottom-8 duration-700">
              
              {/* Left Column: Project Overview */}
              <div className="space-y-8 order-2 lg:order-1">
                 <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-500/10 border border-blue-500/20 text-blue-300 text-sm font-medium tracking-wide">
                    <SparklesIcon className="w-4 h-4" /> DermoReact v2.0
                 </div>
                 <h1 className="text-5xl md:text-7xl font-extrabold tracking-tight leading-tight text-white drop-shadow-lg">
                    Clinical-Grade <br/>
                    <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-400 to-indigo-400 block mt-2 pb-2">Skin Analysis</span>
                 </h1>
                 <p className="text-slate-300 text-lg leading-relaxed max-w-lg border-l-2 border-blue-500/50 pl-4">
                    Powered by advanced deep learning, DermoReact provides instantaneous dermatological insights. Upload lesion images to detect precancerous conditions, compare morphological changes, and generate professional clinical reports.
                 </p>
                 
                 <div className="grid grid-cols-2 gap-6 pt-4">
                    <div className="flex items-start gap-3">
                       <div className="w-10 h-10 rounded-full bg-green-500/10 flex items-center justify-center shrink-0 border border-green-500/20">
                          <CheckBadgeIcon className="w-5 h-5 text-green-400" />
                       </div>
                       <div>
                          <h4 className="text-white font-bold text-sm">High Accuracy</h4>
                          <p className="text-slate-400 text-xs mt-1">Trained on thousands of verified clinical dermoscopic cases.</p>
                       </div>
                    </div>
                    <div className="flex items-start gap-3">
                       <div className="w-10 h-10 rounded-full bg-purple-500/10 flex items-center justify-center shrink-0 border border-purple-500/20">
                          <LockClosedIcon className="w-5 h-5 text-purple-400" />
                       </div>
                       <div>
                          <h4 className="text-white font-bold text-sm">Privacy First</h4>
                          <p className="text-slate-400 text-xs mt-1">Images are processed ephemerally and never shared.</p>
                       </div>
                    </div>
                 </div>
              </div>

              {/* Right Column: Glassmorphic Auth Form */}
              <div className="order-1 lg:order-2 flex justify-center lg:justify-end">
                 <div className="w-full max-w-md glass-panel p-8 border border-white/10 shadow-[0_0_50px_rgba(59,130,246,0.15)] relative overflow-hidden group">
                    {/* Decorative glow */}
                    <div className="absolute top-0 right-0 w-64 h-64 bg-blue-500/10 rounded-full blur-3xl -mr-20 -mt-20 pointer-events-none transition-opacity group-hover:opacity-100 opacity-50" />
                    
                    <div className="flex items-center justify-between mb-8 relative z-10">
                       <h2 className="text-2xl font-bold text-white tracking-wide">
                          {authMode === 'login' ? 'Welcome Back' : 'Create Account'}
                       </h2>
                       <button 
                          onClick={() => setAuthMode(authMode === 'login' ? 'signup' : 'login')}
                          className="text-xs text-blue-400 hover:text-blue-300 uppercase tracking-widest font-bold"
                       >
                          {authMode === 'login' ? 'Sign Up Instead' : 'Login Instead'}
                       </button>
                    </div>

                    <form onSubmit={handleAuthSubmit} className="space-y-6 relative z-10">
                       <div className="space-y-4">
                          <div>
                             <label className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2 block">Full Name</label>
                             <div className="relative">
                                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                                   <UserCircleIcon className="w-5 h-5 text-slate-500" />
                                </div>
                                <input 
                                   type="text" 
                                   required
                                   value={userProfile.name}
                                   onChange={(e) => setUserProfile({...userProfile, name: e.target.value})}
                                   className="w-full bg-slate-900/50 border border-slate-700/50 text-white rounded-lg pl-10 pr-4 py-3 focus:outline-none focus:border-blue-500/50 focus:ring-1 focus:ring-blue-500/50 transition-all placeholder:text-slate-600"
                                   placeholder="Dr. Jane Doe"
                                />
                             </div>
                          </div>
                          
                          <div>
                             <label className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2 block">Email Address</label>
                             <div className="relative">
                                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                                   <EnvelopeIcon className="w-5 h-5 text-slate-500" />
                                </div>
                                <input 
                                   type="email" 
                                   required
                                   value={userProfile.email}
                                   onChange={(e) => setUserProfile({...userProfile, email: e.target.value})}
                                   className="w-full bg-slate-900/50 border border-slate-700/50 text-white rounded-lg pl-10 pr-4 py-3 focus:outline-none focus:border-blue-500/50 focus:ring-1 focus:ring-blue-500/50 transition-all placeholder:text-slate-600"
                                   placeholder="clinic@example.com"
                                />
                             </div>
                          </div>

                          {authMode === 'signup' && (
                             <div>
                                <label className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2 block">Create Password</label>
                                <div className="relative">
                                   <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                                      <LockClosedIcon className="w-5 h-5 text-slate-500" />
                                   </div>
                                   <input 
                                      type="password" 
                                      required
                                      className="w-full bg-slate-900/50 border border-slate-700/50 text-white rounded-lg pl-10 pr-4 py-3 focus:outline-none focus:border-blue-500/50 focus:ring-1 focus:ring-blue-500/50 transition-all placeholder:text-slate-600"
                                      placeholder="••••••••"
                                   />
                                </div>
                             </div>
                          )}
                       </div>

                       <button 
                          type="submit"
                          className="glow-button w-full py-3.5 text-base font-bold bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 flex items-center justify-center gap-2 mt-8"
                       >
                          <FingerPrintIcon className="w-5 h-5 opacity-70" />
                          {authMode === 'login' ? 'Secure Login' : 'Create Secure Profile'}
                       </button>

                       {authMode === 'login' && (
                          <div className="text-center mt-4">
                             <a href="#" className="text-xs text-slate-500 hover:text-slate-300">Forgot your password?</a>
                          </div>
                       )}
                    </form>

                     {/* Divider */}
                     <div className="relative flex items-center my-6">
                        <div className="flex-grow border-t border-slate-700/60" />
                        <span className="mx-4 text-xs text-slate-500 uppercase tracking-widest font-bold">or</span>
                        <div className="flex-grow border-t border-slate-700/60" />
                     </div>

                     {/* Google Sign-In */}
                     <button
                        onClick={handleGoogleLoginSuccess}
                        className="w-full flex items-center justify-center gap-3 py-3 px-5 bg-white/5 hover:bg-white/10 border border-white/10 hover:border-white/20 rounded-xl transition-all duration-200 text-white font-semibold group"
                     >
                        {/* Google G icon */}
                        <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0" xmlns="http://www.w3.org/2000/svg">
                          <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
                          <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
                          <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z" fill="#FBBC05"/>
                          <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
                        </svg>
                        <span className="text-sm group-hover:text-white transition-colors">Continue with Google</span>
                     </button>
                 </div>
              </div>

           </div>
        )}
        
        {currentView === 'home' && (
          <>
            {/* Hero Top Section with 3D Graphic Area */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-center mb-16">
          <div className="space-y-6">
            <h1 className="text-5xl md:text-6xl font-extrabold tracking-tight leading-tight text-white drop-shadow-lg">
              Innovative AI for <br/>
              <span className="gradient-text-blue block mt-2">Dermatological</span>
              Insight & Prevention
            </h1>
            <p className="text-slate-300 text-lg max-w-lg leading-relaxed drop-shadow-md">
              Utilize advanced AI to analyze skin lesion images, aiding in the early detection and prevention of dermatological disorders.
            </p>
            <button onClick={scrollToUpload} className="glow-button px-8 py-3 mt-4 text-lg">
              Get Started
            </button>
          </div>
          
          <div className="relative h-80 lg:h-[400px] flex items-center justify-center">
             {/* Central '3D' glowing structure placeholder */}
             <div className="absolute inset-0 bg-blue-500/10 rounded-full blur-3xl" />
             <div className="w-64 h-64 border-[16px] border-blue-500/20 rounded-full flex items-center justify-center shadow-[0_0_100px_rgba(59,130,246,0.3)]">
                <div className="w-48 h-48 border-[12px] border-blue-400/30 rounded-full flex items-center justify-center">
                    <div className="w-32 h-32 bg-gradient-to-tr from-blue-600 to-indigo-400 rounded-full animate-pulse blur-[2px]" />
                </div>
             </div>
          </div>
        </div>

        {/* The Two Main Action Cards representing the Image Upload logic */}
        <div ref={uploadSectionRef} className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-10 w-full scroll-mt-24">
          
          {/* Step 1: Upload */}
          <div className="glass-glow-card p-8 flex flex-col justify-between relative group">
            <div className="mb-8">
              <h3 className="text-2xl font-bold text-white mb-3">Step 1: Upload Dermatoscopic Image</h3>
              <p className="text-sm text-slate-300 max-w-md leading-relaxed">
                Upload a clear lesion photo or capture one using your device webcam. Minimum 100x100 px resolution required.
              </p>
            </div>
            
            <label className="glow-button py-4 w-full cursor-pointer overflow-hidden border border-blue-400/40">
              <CameraIcon className="w-6 h-6 text-blue-300" />
              <span className="text-lg tracking-wide">{previewUrl ? 'Change Image' : 'Upload Image'}</span>
              <input type="file" className="hidden" accept="image/*" onChange={handleImageChange} />
            </label>

            {previewUrl && (
              <div className="mt-6 rounded-xl overflow-hidden border border-blue-500/30 ring-1 ring-white/10 relative">
                  <img src={previewUrl} alt="Preview" className="w-full h-32 object-cover opacity-80" />
                  <div className="absolute inset-0 bg-blue-900/40 blend-multiply" />
              </div>
            )}
          </div>

          {/* Step 2: Analyze */}
          <div className="glass-glow-card p-8 flex flex-col relative">
            <div className="mb-auto">
              <h3 className="text-2xl font-bold text-white mb-3">Step 2: Run AI Evaluation</h3>
              <p className="text-sm text-slate-300 max-w-md leading-relaxed">
                Once uploaded, our AI will analyze the image with a heatmap highlight. Insights will be shown after analysis.
              </p>
            </div>
            
            <button 
              onClick={handleAnalyze}
              disabled={isAnalyzing || !selectedImage}
              className={`glow-button py-4 w-full mt-8 border border-amber-400/40 ${(!selectedImage || isAnalyzing) ? 'opacity-50 cursor-not-allowed' : ''}`}
              style={{ background: 'linear-gradient(180deg, rgba(255,255,255,0.05) 0%, rgba(255,255,255,0) 100%), rgba(59, 130, 246, 0.2)'}}
            >
              {isAnalyzing ? (
                <div className="w-6 h-6 border-2 border-white/50 border-t-white rounded-full animate-spin" />
              ) : (
                <BoltIcon className="w-6 h-6 text-amber-300 drop-shadow-[0_0_8px_rgba(252,211,77,0.8)]" />
              )}
              <span className="text-lg tracking-wide">{isAnalyzing ? 'Processing...' : 'Analyze Image'}</span>
            </button>
          </div>

        </div>

        {/* Results Injection Area */}
        {results && (
          <div className="mb-10 w-full animate-in fade-in slide-in-from-bottom-4 duration-500">
            <div className="glass-glow-card p-8 border border-green-500/30 shadow-[0_0_30px_rgba(34,197,94,0.15)] relative overflow-hidden">
               <div className="absolute top-0 right-0 w-64 h-64 bg-green-500/10 rounded-full blur-3xl -mr-20 -mt-20 pointer-events-none" />
               <h3 className="text-3xl font-bold text-white mb-6 border-b border-white/10 pb-4">Diagnostic Results</h3>
               
               <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                 <div>
                    <h4 className="text-slate-400 uppercase tracking-wider text-xs font-semibold mb-2">Primary Detection</h4>
                    <p className="text-4xl font-bold text-blue-300 mb-1">{results.predictions[0].label}</p>
                    <p className="text-lg text-slate-300 mb-6">Confidence: <span className="text-green-400 font-mono">{(results.predictions[0].confidence * 100).toFixed(1)}%</span></p>

                    <h4 className="text-slate-400 uppercase tracking-wider text-xs font-semibold mb-2">Severity</h4>
                    <span className="inline-block px-3 py-1 bg-amber-500/20 text-amber-200 border border-amber-500/30 rounded-md text-sm mb-6">
                      {results.diagnostics.severity}
                    </span>

                    <h4 className="text-slate-400 uppercase tracking-wider text-xs font-semibold mb-2">Key Symptoms</h4>
                    <ul className="mb-6 space-y-2">
                       {results.diagnostics.symptoms.slice(0,3).map((sym, i) => (
                         <li key={i} className="text-sm text-slate-200 flex items-start gap-2">
                            <span className="text-blue-400">•</span> {sym}
                         </li>
                       ))}
                    </ul>
                 </div>

                 {results.heatmap_base64 && (
                   <div className="flex flex-col items-center justify-center p-4">
                      
                      {/* Premium AI Map Container */}
                      <div className="relative group w-full max-w-sm">
                        {/* Outer Animated Glow */}
                        <div className="absolute -inset-1 bg-gradient-to-r from-blue-600 via-purple-500 to-indigo-600 rounded-2xl blur-lg opacity-70 group-hover:opacity-100 transition duration-1000 group-hover:duration-200 animate-tilt"></div>
                        
                        {/* Inner Glass Frame */}
                        <div className="relative rounded-xl bg-slate-900 border border-slate-700/50 overflow-hidden shadow-2xl flex flex-col items-center">
                          
                          {/* Top Header Bar */}
                          <div className="w-full bg-slate-800/80 px-4 py-2 border-b border-white/5 flex items-center justify-between">
                             <p className="text-xs font-bold text-blue-300 tracking-widest uppercase flex items-center gap-2">
                               <ViewfinderCircleIcon className="w-4 h-4 text-purple-400"/> AI Attention Map
                             </p>
                             <div className="flex gap-1">
                               <div className="w-2 h-2 rounded-full bg-red-400/80 mt-0.5" />
                               <div className="w-2 h-2 rounded-full bg-green-400/80 mt-0.5" />
                               <div className="w-2 h-2 rounded-full bg-blue-400/80 mt-0.5" />
                             </div>
                          </div>

                          {/* Image Display Area with Scanner Effect */}
                          <div className="relative w-full aspect-square md:aspect-auto">
                            <img src={results.heatmap_base64} alt="Grad-CAM Focus Area" className="w-full h-full object-cover opacity-90" />
                            
                            {/* Sci-fi Overlay Lines */}
                            <div className="absolute inset-0 bg-[linear-gradient(rgba(255,255,255,0.03)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.03)_1px,transparent_1px)] bg-[size:20px_20px] pointer-events-none" />
                            
                            {/* Animated Scanner Line */}
                            <div className="absolute top-0 left-0 w-full h-0.5 bg-blue-400 shadow-[0_0_10px_rgba(96,165,250,0.8)] opacity-70 animate-[scan_3s_ease-in-out_infinite]" />
                          </div>
                          
                          {/* Bottom Info Bar */}
                          <div className="w-full bg-slate-900/90 p-3 text-center border-t border-white/5">
                            <p className="text-[10px] text-slate-400 uppercase tracking-widest font-mono">
                              Grad-CAM Localization Active
                            </p>
                          </div>

                        </div>
                      </div>
                   </div>
                 )}
               </div>
            </div>
          </div>
        )}

        {/* 4-Column Feature Grid (Avatars) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 w-full">
          {[
            { title: "Disease Detection", subtitle: "Identify skin conditions", icon: "detection.svg", badge: MagnifyingGlassPlusIcon, viewId: 'disease-detection' },
            { title: "Image Classification", subtitle: "Categorize lesions", icon: "classification.svg", badge: ViewfinderCircleIcon, viewId: 'compare' },
            { title: "Analytics Dashboard", subtitle: "View diagnostic stats", icon: "analytics.svg", badge: ChartPieIcon, viewId: 'analytics' },
            { title: "Advanced Tools", subtitle: "Use expert level features", icon: "advanced.svg", badge: WrenchScrewdriverIcon, viewId: 'advanced' }
          ].map((feat, idx) => (
             <div key={idx} onClick={() => setCurrentView(feat.viewId)} className="glass-panel p-6 flex flex-col items-center text-center relative hover:bg-white/10 transition-colors cursor-pointer border border-blue-400/20">
                {/* Top right icon badge */}
                <div className="absolute top-4 right-4 w-8 h-8 rounded-full bg-blue-500/20 flex items-center justify-center border border-blue-400/30">
                  <feat.badge className="w-4 h-4 text-blue-300" />
                </div>
                
                {/* 3D Avatar Image */}
                <div className="w-24 h-24 rounded-full bg-gradient-to-b from-blue-500/20 to-transparent border border-blue-400/30 p-2 mb-4 relative shadow-[0_0_20px_rgba(59,130,246,0.15)]">
                   <img src={`/icons/${feat.icon}`} alt={feat.title} className="w-full h-full object-cover" />
                </div>
                
                <h4 className="text-lg font-bold text-white mb-1 shadow-black drop-shadow-md">{feat.title}</h4>
                <p className="text-xs text-slate-400 flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-blue-400 shrink-0" />
                  {feat.subtitle}
                </p>
             </div>
          ))}
        </div>
          </>
        )}

        {/* View Placeholders */}
        {currentView === 'disease-detection' && (
           <div className="w-full animate-in fade-in slide-in-from-bottom-4 duration-500">
              <div className="glass-glow-card p-10 relative overflow-hidden">
                 <h2 className="text-4xl font-bold text-white mb-4">Disease Information</h2>
                 <p className="text-slate-300 text-lg mb-8">Detailed breakdown of the identified condition</p>
                 
                 {results ? (
                    <div className="space-y-6">
                       <div className="p-6 bg-blue-900/20 border border-blue-500/30 rounded-xl">
                          <h3 className="text-2xl font-bold text-blue-300 mb-2">{results.predictions[0].label}</h3>
                          <p className="text-slate-300">{results.diagnostics.description}</p>
                       </div>
                       
                       <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                          <div className="p-6 bg-slate-800/50 border border-white/10 rounded-xl">
                             <h4 className="text-lg font-bold text-white mb-3 flex items-center gap-2"><PlusCircleIcon className="w-5 h-5 text-green-400"/> Medical Advice</h4>
                             <p className="text-sm text-slate-300 leading-relaxed">{results.diagnostics.medical_advice}</p>
                          </div>
                          
                          <div className="p-6 bg-slate-800/50 border border-white/10 rounded-xl">
                             <h4 className="text-lg font-bold text-white mb-3 flex items-center gap-2"><MagnifyingGlassPlusIcon className="w-5 h-5 text-amber-400"/> Prevention Strategies</h4>
                             <p className="text-sm text-slate-300 leading-relaxed">{results.diagnostics.prevention}</p>
                          </div>
                       </div>
                    </div>
                 ) : (
                    <div className="flex flex-col items-center justify-center py-20 text-center">
                       <ViewfinderCircleIcon className="w-16 h-16 text-slate-500 mb-4 opacity-50" />
                       <h3 className="text-xl font-bold text-slate-300 mb-2">No Analysis Data Available</h3>
                       <p className="text-sm text-slate-400 max-w-md">Please upload an image and run the AI evaluation from the Home screen first to view detailed disease insights.</p>
                       <button onClick={() => setCurrentView('home')} className="mt-8 glow-button px-6 py-2">Go to Upload</button>
                    </div>
                 )}
              </div>
           </div>
        )}

        {currentView === 'compare' && (
           <div className="w-full animate-in fade-in slide-in-from-bottom-4 duration-500">
              <div className="glass-glow-card p-10 relative overflow-hidden">
                 <h2 className="text-4xl font-bold text-white mb-2">Image Classification & Comparison</h2>
                 <p className="text-slate-300 text-lg mb-10">Upload two dermatoscopic images to compare structural similarities and differences side-by-side.</p>
                 
                 <div className="grid grid-cols-1 md:grid-cols-2 gap-8 mb-10">
                    {/* Image 1 Dropzone */}
                    <div className="glass-panel p-6 border border-white/10 flex flex-col items-center justify-center relative group min-h-[250px]">
                      <h4 className="absolute top-4 left-4 text-xs font-bold text-slate-400 uppercase tracking-widest">Image 1 (Reference)</h4>
                      
                      {!comparePreview1 ? (
                         <label className="glow-button px-6 py-3 cursor-pointer mt-4 cursor-pointer">
                           <CameraIcon className="w-5 h-5 text-blue-300" />
                           <span>Select Image</span>
                           <input type="file" className="hidden" accept="image/*" onChange={handleCompareImage1Change} />
                         </label>
                      ) : (
                         <label className="w-full h-full cursor-pointer relative mt-6 rounded-lg overflow-hidden border border-blue-500/30">
                            <img src={comparePreview1} className="w-full h-full object-cover opacity-80 group-hover:opacity-100 transition-opacity" />
                            <div className="absolute inset-0 bg-black/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                               <span className="text-white font-bold tracking-widest flex items-center gap-2"><ArrowsRightLeftIcon className="w-5 h-5"/> Replace</span>
                            </div>
                            <input type="file" className="hidden" accept="image/*" onChange={handleCompareImage1Change} />
                         </label>
                      )}
                    </div>
                    
                    {/* Image 2 Dropzone */}
                    <div className="glass-panel p-6 border border-white/10 flex flex-col items-center justify-center relative group min-h-[250px]">
                      <h4 className="absolute top-4 left-4 text-xs font-bold text-slate-400 uppercase tracking-widest">Image 2 (Subject)</h4>
                      
                      {!comparePreview2 ? (
                         <label className="glow-button px-6 py-3 cursor-pointer mt-4 cursor-pointer">
                           <CameraIcon className="w-5 h-5 text-purple-300" />
                           <span>Select Image</span>
                           <input type="file" className="hidden" accept="image/*" onChange={handleCompareImage2Change} />
                         </label>
                      ) : (
                         <label className="w-full h-full cursor-pointer relative mt-6 rounded-lg overflow-hidden border border-purple-500/30">
                            <img src={comparePreview2} className="w-full h-full object-cover opacity-80 group-hover:opacity-100 transition-opacity" />
                            <div className="absolute inset-0 bg-black/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                               <span className="text-white font-bold tracking-widest flex items-center gap-2"><ArrowsRightLeftIcon className="w-5 h-5"/> Replace</span>
                            </div>
                            <input type="file" className="hidden" accept="image/*" onChange={handleCompareImage2Change} />
                         </label>
                      )}
                    </div>
                 </div>
                 
                 <div className="flex justify-center mb-10">
                    <button 
                      onClick={handleCompare}
                      disabled={isComparing || !compareImage1 || !compareImage2}
                      className={`glow-button px-10 py-4 text-xl font-bold border border-blue-400/50 ${(!compareImage1 || !compareImage2 || isComparing) ? 'opacity-50 cursor-not-allowed' : ''}`}
                    >
                      {isComparing ? 'Running Comparison Engine...' : 'Compare Images'}
                    </button>
                 </div>
                 
                 {/* Comparison Results Placehodler */}
                 {compareResults && (
                   <div className="p-8 bg-slate-800/80 border border-green-500/40 rounded-2xl animate-in fade-in mt-6 shadow-[0_0_40px_rgba(34,197,94,0.15)] relative">
                      <div className="absolute top-0 right-0 w-64 h-64 bg-green-500/5 rounded-full blur-3xl -mr-20 -mt-20 pointer-events-none" />
                      
                      <h3 className="text-3xl font-bold text-white mb-8 border-b border-white/10 pb-4 flex items-center gap-3">
                         <ChartPieIcon className="w-8 h-8 text-green-400" /> Image Comparison Analysis
                      </h3>
                      
                      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                         {/* Predictions Column */}
                         <div className="lg:col-span-1 space-y-8">
                            <div>
                               <p className="text-slate-400 text-xs mb-2 uppercase tracking-widest font-bold">Image 1 (Reference)</p>
                               <div className="p-4 bg-blue-900/20 border border-blue-500/30 rounded-xl">
                                  <p className="text-xl font-bold text-blue-300">{compareResults.model_1.prediction}</p>
                               </div>
                            </div>
                            
                            <div>
                               <p className="text-slate-400 text-xs mb-2 uppercase tracking-widest font-bold">Image 2 (Subject)</p>
                               <div className="p-4 bg-purple-900/20 border border-purple-500/30 rounded-xl">
                                  <p className="text-xl font-bold text-purple-300">{compareResults.model_2.prediction}</p>
                               </div>
                            </div>

                            <div className="p-6 bg-black/40 rounded-xl border border-white/5 text-center">
                                <p className="text-slate-400 text-xs mb-3 uppercase tracking-widest font-bold">Structural Similarity</p>
                                <p className="text-6xl font-extrabold text-transparent bg-clip-text bg-gradient-to-r from-green-400 to-blue-500 mb-2 drop-shadow-lg">
                                   {(compareResults.similarity_score * 100).toFixed(1)}%
                                </p>
                            </div>

                             {/* Similarity progress bar */}
                             <div className="p-5 bg-black/30 rounded-xl border border-white/5 space-y-3">
                                <p className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-2">Metric Breakdown</p>
                                {[
                                  { label: 'Morphological', pct: Math.min(100,(compareResults.similarity_score*105).toFixed(1)) },
                                  { label: 'Pigmentation',  pct: Math.min(100,(compareResults.similarity_score*95).toFixed(1)) },
                                  { label: 'Border Pattern', pct: Math.min(100,(compareResults.similarity_score*88).toFixed(1)) },
                                  { label: 'Texture',        pct: Math.min(100,(compareResults.similarity_score*100).toFixed(1)) },
                                ].map((m,i)=>(
                                  <div key={i}>
                                    <div className="flex justify-between text-xs mb-1">
                                       <span className="text-slate-400">{m.label}</span>
                                       <span className="text-white font-mono font-bold">{parseFloat(m.pct).toFixed(1)}%</span>
                                    </div>
                                    <div className="w-full bg-slate-700/50 rounded-full h-1.5 overflow-hidden">
                                       <div className="h-1.5 rounded-full bg-gradient-to-r from-blue-500 to-indigo-400" style={{width:`${m.pct}%`}} />
                                    </div>
                                  </div>
                                ))}
                                <p className="text-xs text-slate-500 pt-1 border-t border-white/5">
                                  {compareResults.similarity_score > 0.8 ? '✅ High structural match — lesions appear similar in nature.' : compareResults.similarity_score > 0.5 ? '⚠️ Moderate match — notable morphological differences present.' : '❌ Low similarity — significantly distinct clinical presentations.'}
                                </p>
                             </div>
                         </div>
                         
                         {/* Detailed Analysis Column */}
                         <div className="lg:col-span-2 space-y-6">
                            
                            {/* Analysis Summary */}
                            <div className="p-6 bg-slate-900/80 border border-slate-700/50 rounded-xl">
                               <h4 className="text-lg font-bold text-white mb-3 border-b border-slate-700 pb-2">Diagnostic Assessment</h4>
                               <p className={`text-base font-semibold ${compareResults.similarity_score > 0.8 ? 'text-green-400' : 'text-amber-400'}`}>
                                  {compareResults.analysis}
                               </p>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                               {/* Physical Changes */}
                               <div className="p-6 bg-slate-900/80 border border-slate-700/50 rounded-xl relative overflow-hidden">
                                  <div className="absolute top-0 right-0 w-32 h-32 bg-amber-500/5 rounded-full blur-2xl -mr-10 -mt-10" />
                                  <h4 className="text-lg font-bold text-white mb-4 flex items-center gap-2">
                                     <MagnifyingGlassPlusIcon className="w-5 h-5 text-amber-400" /> Physical Appearance
                                  </h4>
                                  <div className="space-y-4">
                                     <div>
                                        <p className="text-xs text-slate-500 uppercase font-bold tracking-wider mb-1">Morphology</p>
                                        <p className="text-sm text-slate-300">{compareResults.detailed_comparison.morphology}</p>
                                     </div>
                                     <div>
                                        <p className="text-xs text-slate-500 uppercase font-bold tracking-wider mb-1">Vascular Trend</p>
                                        <p className="text-sm text-slate-300">{compareResults.detailed_comparison.trend}</p>
                                     </div>
                                     {compareResults.detailed_comparison.appearance_notes.length > 0 && (
                                        <div>
                                           <p className="text-xs text-slate-500 uppercase font-bold tracking-wider mb-1">Observation Notes</p>
                                           <ul className="list-disc list-inside text-sm text-slate-300 space-y-1">
                                              {compareResults.detailed_comparison.appearance_notes.map((note, i) => (
                                                 <li key={i}>{note}</li>
                                              ))}
                                           </ul>
                                        </div>
                                     )}
                                  </div>
                               </div>

                               {/* Recommended Remedies */}
                               <div className="p-6 bg-slate-900/80 border border-slate-700/50 rounded-xl relative overflow-hidden">
                                  <div className="absolute top-0 right-0 w-32 h-32 bg-blue-500/5 rounded-full blur-2xl -mr-10 -mt-10" />
                                  <h4 className="text-lg font-bold text-white mb-4 flex items-center gap-2">
                                     <PlusCircleIcon className="w-5 h-5 text-blue-400" /> Recommended Formulations
                                  </h4>
                                  <p className="text-xs text-slate-400 mb-3 border-b border-white/5 pb-2">
                                     Based on skin type profile: <span className="font-bold text-slate-300">{compareResults.detailed_comparison.skin_type}</span>
                                  </p>
                                  <ul className="space-y-3 mt-4">
                                     {compareResults.detailed_comparison.formulations.map((remedy, idx) => (
                                        <li key={idx} className="flex items-start gap-3">
                                           <div className="w-6 h-6 rounded-full bg-blue-500/20 flex items-center justify-center shrink-0 mt-0.5">
                                              <span className="text-blue-400 text-xs font-bold">{idx + 1}</span>
                                           </div>
                                           <p className="text-sm text-slate-300 leading-relaxed">{remedy}</p>
                                        </li>
                                     ))}
                                  </ul>
                               </div>
                            </div>
                            
                         </div>
                      </div>
                   </div>
                 )}
                 
              </div>
           </div>
        )}

        {currentView === 'analytics' && (
           <div className="w-full animate-in fade-in slide-in-from-bottom-4 duration-500">
              <div className="glass-glow-card p-10 relative overflow-hidden">
                 <h2 className="text-4xl font-bold text-white mb-2">Analytics Dashboard</h2>
                 <p className="text-slate-300 text-lg mb-10">Review your past diagnosis history and AI insights.</p>
                 
                 {history.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-20 text-center border border-white/5 rounded-2xl bg-black/20">
                       <ChartPieIcon className="w-16 h-16 text-slate-500 mb-4 opacity-50" />
                       <h3 className="text-xl font-bold text-slate-300 mb-2">No History Found</h3>
                       <p className="text-sm text-slate-400 max-w-md">Run an AI evaluation on the Home screen to generate historical data.</p>
                    </div>
                 ) : (
                    <div className="overflow-x-auto rounded-xl border border-white/10 bg-slate-900/60 shadow-2xl">
                       <table className="w-full text-left text-sm text-slate-300">
                          <thead className="text-xs uppercase bg-slate-800/80 text-blue-300 border-b border-white/10">
                             <tr>
                                <th className="px-6 py-4">Date</th>
                                <th className="px-6 py-4">Diagnosis</th>
                                <th className="px-6 py-4">Confidence</th>
                                <th className="px-6 py-4">Severity</th>
                             </tr>
                          </thead>
                          <tbody className="divide-y divide-white/5">
                             {history.map((item, idx) => (
                                <tr key={idx} className="hover:bg-white/5 transition-colors">
                                   <td className="px-6 py-4 whitespace-nowrap">{new Date(item.date).toLocaleDateString()} {new Date(item.date).toLocaleTimeString()}</td>
                                   <td className="px-6 py-4 font-bold text-white">{item.prediction}</td>
                                   <td className="px-6 py-4 font-mono text-green-400">{(item.confidence * 100).toFixed(1)}%</td>
                                   <td className="px-6 py-4">
                                      <span className={`px-2 py-1 rounded text-xs ${item.severity.includes('High') ? 'bg-red-500/20 text-red-300' : 'bg-amber-500/20 text-amber-300'}`}>
                                        {item.severity}
                                      </span>
                                   </td>
                                </tr>
                             ))}
                          </tbody>
                       </table>
                    </div>
                 )}
              </div>
           </div>
        )}

        {currentView === 'advanced' && (
           <div className="w-full animate-in fade-in slide-in-from-bottom-4 duration-500">
              <div className="glass-glow-card p-10 relative overflow-hidden">
                 <h2 className="text-4xl font-bold text-white mb-2">Advanced Tools</h2>
                 <p className="text-slate-300 text-lg mb-10">Professional-grade features for clinical analysis and record keeping.</p>
                 
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">

                     {/* ===== CLINICAL REPORT CARD ===== */}
                     <div className="glass-panel p-8 border border-blue-500/30 hover:border-blue-400 group transition-all relative">
                        <div className="w-12 h-12 rounded-full bg-blue-500/20 flex items-center justify-center mb-6">
                           <WrenchScrewdriverIcon className="w-6 h-6 text-blue-400" />
                        </div>
                        <h3 className="text-2xl font-bold text-white mb-3">Generate Clinical Report</h3>
                        <p className="text-slate-400 text-sm mb-4">Produces a complete, print-ready PDF including the patient image, full diagnosis, medications, and prevention plan.</p>
                        {!results && (
                          <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-300 text-xs mb-4">
                            ⚠ Upload an image and run AI analysis first.
                          </div>
                        )}
                        <button
                          onClick={() => { window.print(); }}
                          disabled={!results}
                          className={`glow-button w-full py-3 ${!results ? 'opacity-50 cursor-not-allowed' : ''}`}
                        >
                          {results ? '🖨  Export Clinical PDF' : 'Run an Analysis First'}
                        </button>

                        {/* PRINT-ONLY FULL CLINICAL REPORT */}
                        <div className="hidden print:block fixed top-0 left-0 w-full min-h-screen bg-white text-black z-[999] p-8 font-sans text-sm">
                           {/* Header */}
                           <div className="flex justify-between items-start border-b-4 border-blue-700 pb-5 mb-7">
                              <div>
                                 <h1 className="text-3xl font-extrabold text-blue-900 tracking-tight">DermoReact</h1>
                                 <p className="text-base text-blue-600 font-semibold">AI Dermatological Clinical Report</p>
                                 <p className="text-xs text-gray-400 mt-1">For Educational &amp; Research Purposes Only</p>
                              </div>
                              <div className="text-right text-xs text-gray-500">
                                 <p className="font-bold text-sm text-gray-700">Report Date</p>
                                 <p>{new Date().toLocaleDateString('en-IN',{day:'numeric',month:'long',year:'numeric'})}</p>
                                 <p>{new Date().toLocaleTimeString()}</p>
                              </div>
                           </div>
                           {/* Patient + Image row */}
                           <div className="grid grid-cols-2 gap-6 mb-6">
                              <div className="bg-blue-50 border border-blue-100 rounded-xl p-4">
                                 <h2 className="text-xs font-bold uppercase text-blue-700 tracking-widest mb-3">Patient Details</h2>
                                 <table className="w-full text-xs">
                                    <tbody>
                                       <tr><td className="font-semibold text-gray-500 py-0.5 w-1/3">Name</td><td className="text-gray-900 font-semibold">{userProfile.name||'—'}</td></tr>
                                       <tr><td className="font-semibold text-gray-500 py-0.5">Email</td><td className="text-gray-900">{userProfile.email||'—'}</td></tr>
                                       <tr><td className="font-semibold text-gray-500 py-0.5">Age</td><td className="text-gray-900">{riskProfile.age?riskProfile.age+' yrs':'—'}</td></tr>
                                       <tr><td className="font-semibold text-gray-500 py-0.5">Skin Type</td><td className="text-gray-900">{riskProfile.skinType}</td></tr>
                                       <tr><td className="font-semibold text-gray-500 py-0.5">UV Exposure</td><td className="text-gray-900">{riskProfile.sunExposure}</td></tr>
                                       <tr><td className="font-semibold text-gray-500 py-0.5">Family Hx</td><td className="text-gray-900">{riskProfile.familyHistory?'Yes':'No'}</td></tr>
                                       <tr><td className="font-semibold text-gray-500 py-0.5">Smoking</td><td className="text-gray-900">{riskProfile.smokingHistory?'Yes':'No'}</td></tr>
                                    </tbody>
                                 </table>
                              </div>
                              <div className="bg-gray-50 border border-gray-200 rounded-xl p-4 flex flex-col items-center justify-center">
                                 <h2 className="text-xs font-bold uppercase text-gray-500 tracking-widest mb-2 self-start">Submitted Skin Image</h2>
                                 {previewUrl
                                   ? <img src={previewUrl} alt="Skin lesion" className="max-h-36 rounded-lg object-contain border border-gray-300 shadow" />
                                   : <p className="text-gray-400 text-xs italic">No image</p>}
                              </div>
                           </div>
                           {results && (<>
                              {/* Diagnosis */}
                              <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 mb-5">
                                 <h2 className="text-base font-bold text-blue-900 border-b border-blue-200 pb-2 mb-3">AI Diagnosis Summary</h2>
                                 <div className="grid grid-cols-3 gap-3 mb-3">
                                    <div><p className="text-gray-400 text-xs uppercase font-bold mb-0.5">Diagnosis</p><p className="font-bold text-blue-800">{results.predictions[0].label}</p></div>
                                    <div><p className="text-gray-400 text-xs uppercase font-bold mb-0.5">AI Confidence</p><p className="font-bold text-green-700">{(results.predictions[0].confidence*100).toFixed(1)}%</p></div>
                                    <div><p className="text-gray-400 text-xs uppercase font-bold mb-0.5">Severity</p><p className="font-bold text-orange-600">{results.diagnostics.severity}</p></div>
                                 </div>
                                 <p className="text-gray-700 leading-relaxed">{results.diagnostics.description}</p>
                              </div>
                              {/* Symptoms */}
                              {results.diagnostics.symptoms&&results.diagnostics.symptoms.length>0&&(
                                 <div className="bg-gray-50 border border-gray-200 rounded-xl p-4 mb-5">
                                    <h2 className="text-sm font-bold text-gray-800 mb-2">Observed Symptoms</h2>
                                    <ul className="list-disc list-inside text-gray-700 space-y-0.5 columns-2">{results.diagnostics.symptoms.map((s,i)=><li key={i}>{s}</li>)}</ul>
                                 </div>
                              )}
                              {/* Meds + Advice */}
                              <div className="grid grid-cols-2 gap-5 mb-5">
                                 <div className="bg-green-50 border border-green-200 rounded-xl p-4">
                                    <h2 className="text-sm font-bold text-green-800 mb-2">Medical Advice</h2>
                                    <p className="text-gray-700 leading-relaxed">{results.diagnostics.medical_advice}</p>
                                 </div>
                                 <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 overflow-y-auto max-h-[300px]">
                                    <h2 className="text-sm font-bold text-amber-800 mb-2">Recommended Medications</h2>
                                    {results.formulations && (results.formulations.creams?.length > 0 || results.formulations.tablets?.length > 0) ? (
                                       <div className="space-y-3">
                                          {results.formulations.creams?.length > 0 && (
                                             <div>
                                                <p className="text-[10px] font-bold text-amber-600 uppercase mb-1">Topical Options</p>
                                                <ul className="text-xs text-gray-700 space-y-1">
                                                   {results.formulations.creams.map((c, i) => (
                                                      <li key={i}><span className="font-bold">{c.name}</span>: {c.frequency} for {c.duration}</li>
                                                   ))}
                                                </ul>
                                             </div>
                                          )}
                                          {results.formulations.tablets?.length > 0 && (
                                             <div>
                                                <p className="text-[10px] font-bold text-amber-600 uppercase mb-1">Systemic/Supportive</p>
                                                <ul className="text-xs text-gray-700 space-y-1">
                                                   {results.formulations.tablets.map((t, i) => (
                                                      <li key={i}><span className="font-bold">{t.name}</span>: {t.dosage} - {t.purpose}</li>
                                                   ))}
                                                </ul>
                                             </div>
                                          )}
                                       </div>
                                    ) : (
                                       <ul className="text-gray-700 space-y-1 text-sm">
                                          <li>1. Broad-spectrum SPF 50+ sunscreen (daily)</li>
                                          <li>2. Gentle non-comedogenic cleanser</li>
                                          <li>3. Dermatologist follow-up in 4–6 weeks</li>
                                          <li>4. Professional biopsy recommended for final diagnosis</li>
                                       </ul>
                                    )}
                                 </div>
                              </div>
                              {/* Prevention */}
                              <div className="bg-purple-50 border border-purple-200 rounded-xl p-4 mb-5">
                                 <h2 className="text-sm font-bold text-purple-800 mb-2">Prevention Strategies</h2>
                                 <p className="text-gray-700 leading-relaxed">{results.diagnostics.prevention}</p>
                              </div>
                              {/* Risk */}
                              {riskScore!==null&&(<div className="bg-red-50 border border-red-200 rounded-xl p-4 mb-5">
                                 <h2 className="text-sm font-bold text-red-800 mb-1">Holistic Risk Score</h2>
                                 <p className="text-gray-700">{riskScore}/100 — {riskScore<30?'Low Risk':riskScore<60?'Moderate Risk':'High Risk'}</p>
                              </div>)}
                              {/* Disclaimer */}
                              <div className="border-t border-gray-300 pt-4 text-center text-xs text-gray-400">
                                 <p>This AI report is for educational purposes only and does not constitute a clinical diagnosis. Always consult a certified dermatologist.</p>
                              </div>
                           </>)}
                        </div>
                     </div>

                     {/* ===== HOLISTIC RISK PROFILE CARD ===== */}
                     <div className="glass-panel p-8 border border-purple-500/30 hover:border-purple-400 group transition-all">
                        <div className="w-12 h-12 rounded-full bg-purple-500/20 flex items-center justify-center mb-6">
                           <PlusCircleIcon className="w-6 h-6 text-purple-400" />
                        </div>
                        <h3 className="text-2xl font-bold text-white mb-2">Holistic Risk Profile</h3>
                        <p className="text-slate-400 text-sm mb-6">Fill in your demographics to compute your long-term dermatological risk score.</p>

                        {showRisk && riskScore !== null && (
                           <div className="mb-8 p-6 bg-slate-900/80 rounded-2xl border border-purple-500/50 shadow-[0_0_20px_rgba(168,85,247,0.15)] animate-in fade-in slide-in-from-top-4 duration-300">
                              <p className="text-xs text-purple-300 uppercase tracking-widest font-bold mb-4 flex items-center gap-2">
                                 <SparklesIcon className="w-4 h-4" /> Your Calculated Risk Score
                              </p>
                              <div className="flex items-center gap-6 mb-4">
                                 <div className="shrink-0 relative">
                                    <svg className="w-24 h-24 transform -rotate-90">
                                       <circle cx="48" cy="48" r="44" stroke="currentColor" strokeWidth="8" fill="transparent" className="text-slate-800" />
                                       <circle cx="48" cy="48" r="44" stroke="currentColor" strokeWidth="8" fill="transparent" strokeDasharray="276" strokeDashoffset={276 - (276 * riskScore) / 100} className={`transition-all duration-1000 ease-out ${riskScore<30?'text-green-500':riskScore<60?'text-amber-500':'text-red-500'}`} />
                                    </svg>
                                    <div className="absolute inset-0 flex flex-col items-center justify-center">
                                       <span className="text-2xl font-black text-white">{riskScore}</span>
                                    </div>
                                 </div>
                                 <div>
                                    <p className={`text-xl font-bold mb-2 ${riskScore<30?'text-green-400':riskScore<60?'text-amber-400':'text-red-400'}`}>
                                       {riskScore<30?'🟢 Low Risk':riskScore<60?'🟡 Moderate Risk':'🔴 High Risk'}
                                    </p>
                                    <p className="text-sm text-slate-300">
                                       {riskScore<30?'Maintain healthy sun protection habits.':riskScore<60?'Annual dermatologist review strongly advised.':'Seek professional evaluation immediately.'}
                                    </p>
                                 </div>
                              </div>
                              <div className="text-xs text-slate-400 space-y-1 bg-black/20 p-3 rounded-xl border border-white/5">
                                 <p className="flex justify-between"><span>Factors included:</span> <span>Age, Skin Type, UV, Lifestyle factors</span></p>
                                 {results && <p className="flex justify-between text-purple-300"><span>AI Integration:</span> <span>Active detection confidence considered</span></p>}
                              </div>
                           </div>
                        )}

                        <div className="space-y-4 pt-2 border-t border-white/10">
                           <div>
                              <label className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1 block">Age (years)</label>
                              <input type="number" min="1" max="120" placeholder="e.g. 34"
                                className="w-full bg-slate-900/50 border border-slate-700/50 text-white rounded-lg px-4 py-2.5 focus:outline-none focus:border-purple-500/50 text-sm"
                                value={riskProfile.age} onChange={e=>setRiskProfile({...riskProfile,age:e.target.value})} />
                           </div>
                           <div>
                              <label className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1 block">Fitzpatrick Skin Type</label>
                              <select className="w-full bg-slate-900/50 border border-slate-700/50 text-white rounded-lg px-4 py-2.5 focus:outline-none focus:border-purple-500/50 text-sm"
                                value={riskProfile.skinType} onChange={e=>setRiskProfile({...riskProfile,skinType:e.target.value})}>
                                <option value="Type I">Type I — Very Fair, Always Burns</option>
                                <option value="Type II">Type II — Fair, Usually Burns</option>
                                <option value="Type III">Type III — Medium, Sometimes Burns</option>
                                <option value="Type IV">Type IV — Olive, Rarely Burns</option>
                                <option value="Type V">Type V — Brown, Rarely Burns</option>
                                <option value="Type VI">Type VI — Dark, Never Burns</option>
                              </select>
                           </div>
                           <div>
                              <label className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1 block">Daily Sun Exposure</label>
                              <select className="w-full bg-slate-900/50 border border-slate-700/50 text-white rounded-lg px-4 py-2.5 focus:outline-none focus:border-purple-500/50 text-sm"
                                value={riskProfile.sunExposure} onChange={e=>setRiskProfile({...riskProfile,sunExposure:e.target.value})}>
                                <option value="Minimal">Minimal (&lt;30 min/day)</option>
                                <option value="Moderate">Moderate (30–120 min)</option>
                                <option value="High">High (2–4 hrs/day)</option>
                                <option value="Extreme">Extreme (&gt;4 hrs/day)</option>
                              </select>
                           </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                              <div>
                                 <label className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1 block">Gender / Biological Sex</label>
                                 <select className="w-full bg-slate-900/50 border border-slate-700/50 text-white rounded-lg px-4 py-2.5 focus:outline-none focus:border-purple-500/50 text-sm"
                                   value={riskProfile.gender} onChange={e=>setRiskProfile({...riskProfile,gender:e.target.value})}>
                                   <option value="Not specified">Prefer not to say</option>
                                   <option value="Male">Male</option>
                                   <option value="Female">Female</option>
                                   <option value="Other">Other / Non-binary</option>
                                 </select>
                              </div>
                              <div>
                                 <label className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1 block">Severe Sunburns (Lifetime)</label>
                                 <select className="w-full bg-slate-900/50 border border-slate-700/50 text-white rounded-lg px-4 py-2.5 focus:outline-none focus:border-purple-500/50 text-sm"
                                   value={riskProfile.pastSunburns} onChange={e=>setRiskProfile({...riskProfile,pastSunburns:e.target.value})}>
                                   <option value="None">Zero severe burns</option>
                                   <option value="1-2">1–2 severe burns</option>
                                   <option value="3-5">3–5 severe burns</option>
                                   <option value="6+">6 or more severe burns</option>
                                 </select>
                              </div>
                              <div>
                                 <label className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1 block">Protective Clothing Usage</label>
                                 <select className="w-full bg-slate-900/50 border border-slate-700/50 text-white rounded-lg px-4 py-2.5 focus:outline-none focus:border-purple-500/50 text-sm"
                                   value={riskProfile.protectiveClothing} onChange={e=>setRiskProfile({...riskProfile,protectiveClothing:e.target.value})}>
                                   <option value="Always">Always when outdoors</option>
                                   <option value="Never">Rarely or Never</option>
                                 </select>
                              </div>
                              <div>
                                 <label className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1 block">Primary Environment</label>
                                 <select className="w-full bg-slate-900/50 border border-slate-700/50 text-white rounded-lg px-4 py-2.5 focus:outline-none focus:border-purple-500/50 text-sm"
                                   value={riskProfile.occupation} onChange={e=>setRiskProfile({...riskProfile,occupation:e.target.value})}>
                                   <option value="Indoor">Always Indoor</option>
                                   <option value="Mixed">Mixed Indoor/Outdoor</option>
                                   <option value="Outdoor">Outdoor / Construction</option>
                                 </select>
                              </div>
                            </div>



                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-2">
                              {[
                                ['familyHistory', 'Family history of skin cancer'],
                                ['smokingHistory', 'History of smoking'],
                                ['immunocompromised', 'Immunocompromised status'],
                                ['vitaminD', 'Takes Vitamin D supplements'],
                                ['highUVArea', 'Lives in High-UV/Altitude area'],
                                ['usesSunscreen', 'Uses SPF 30+ daily'],
                                ['frequentOutdoors', 'Frequent outdoor recreation']
                              ].map(([key, label]) => (
                                <label key={key} className="flex items-center gap-3 cursor-pointer group bg-slate-900/30 p-3 rounded-xl border border-white/5 hover:border-purple-500/30 transition-all select-none">
                                  <input 
                                    type="checkbox" 
                                    className="hidden" 
                                    checked={riskProfile[key] || false} 
                                    onChange={() => setRiskProfile(p => ({ ...p, [key]: !p[key] }))} 
                                  />
                                  <div className={`w-5 h-5 rounded border flex items-center justify-center transition-colors shrink-0 ${riskProfile[key] ? 'bg-purple-500 border-purple-400' : 'bg-slate-800 border-slate-600'}`}>
                                    {riskProfile[key] && <span className="text-white text-xs font-bold">✓</span>}
                                  </div>
                                  <span className="text-sm text-slate-300 group-hover:text-white transition-colors">{label}</span>
                                </label>
                              ))}
                            </div>

                            <button onClick={calculateRiskProfile}
                              className="glow-button w-full py-4 mt-6 border border-purple-400/50 shadow-lg shadow-purple-900/20 font-bold text-lg"
                              style={{background:'linear-gradient(135deg,rgba(168,85,247,0.3),rgba(99,102,241,0.3))'}}>
                              Recalculate Holistic Risk Score
                            </button>
                         </div>
                        </div>
                     </div>
                  </div>
              </div>
        )}


        {/* ===== CONTACT VIEW ===== */}
        {currentView === 'contact' && (
          <div className="w-full max-w-5xl mx-auto px-6 py-10 space-y-12 animate-in fade-in">
            
            {/* Page Header */}
            <div className="text-center">
              <h2 className="text-4xl font-bold text-white mb-2">Contact & Support</h2>
              <p className="text-slate-400 text-lg">Reach us for feedback, bug reports, or collaboration</p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-10">

              {/* Contact Details Card */}
              <div className="glass-panel p-8 border border-blue-500/30 space-y-6">
                <h3 className="text-xl font-bold text-white">Project Developers</h3>
                
                {[
                  { name: 'Ashwineuma K R', role: 'Lead ML Engineer & Backend', email: 'ashwineuma.bt22@bitsathy.ac.in', github: 'github.com/ashwineuma', avatar: 'A' },
                  { name: 'Thenmalar S', role: 'Frontend Engineer & UI/UX', email: 'thenmalar.bt22@bitsahy.ac.in', github: 'github.com/thenmalar', avatar: 'T' },
                ].map((dev, i) => (
                  <div key={i} className="flex gap-4 items-start p-4 bg-white/5 rounded-xl border border-white/10">
                    <div className="w-12 h-12 rounded-full bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center text-white font-bold text-lg shrink-0">{dev.avatar}</div>
                    <div className="min-w-0">
                      <p className="font-bold text-white">{dev.name}</p>
                      <p className="text-xs text-slate-400 mb-2">{dev.role}</p>
                      <a href={`mailto:${dev.email}`} className="text-blue-400 hover:underline text-xs block">📧 {dev.email}</a>
                      <a href={`https://${dev.github}`} target="_blank" rel="noopener noreferrer" className="text-blue-400 hover:underline text-xs block">🔗 {dev.github}</a>
                    </div>
                  </div>
                ))}

                <div className="p-5 bg-blue-500/10 border border-blue-400/20 rounded-xl">
                  <p className="text-sm font-bold text-blue-300 mb-2">Project Info</p>
                  <p className="text-xs text-slate-400">DermoReact is an AI-powered dermatological diagnosis tool built with React (frontend) and FastAPI (backend), using a deep learning model trained on the HAM10000 dataset.</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {['React 19','FastAPI','TensorFlow','Tailwind CSS','Firebase Auth'].map(t=>(
                      <span key={t} className="px-3 py-1 bg-slate-700/50 text-slate-300 rounded-full text-xs">{t}</span>
                    ))}
                  </div>
                </div>
              </div>

              {/* Feature Usage Stats + Send Message */}
              <div className="space-y-6">



                {/* Quick Contact Card */}
                <div className="glass-panel p-6 border border-green-500/20 relative">
                  <h3 className="text-lg font-bold text-white mb-4">📬 Send a Message</h3>
                  <div className="space-y-3">
                    <input type="text" placeholder="Your name" value={contactForm.name} onChange={e => setContactForm({...contactForm, name: e.target.value})} className="w-full bg-slate-900/50 border border-slate-700/50 text-white rounded-lg px-4 py-2.5 text-sm focus:outline-none focus:border-blue-500/50" disabled={contactForm.sending || contactForm.sent} />
                    <input type="email" placeholder="Your email" value={contactForm.email} onChange={e => setContactForm({...contactForm, email: e.target.value})} className="w-full bg-slate-900/50 border border-slate-700/50 text-white rounded-lg px-4 py-2.5 text-sm focus:outline-none focus:border-blue-500/50" disabled={contactForm.sending || contactForm.sent} />
                    <textarea placeholder="Your message or feedback..." rows={4} value={contactForm.message} onChange={e => setContactForm({...contactForm, message: e.target.value})}
                      className="w-full bg-slate-900/50 border border-slate-700/50 text-white rounded-lg px-4 py-2.5 text-sm focus:outline-none focus:border-blue-500/50 resize-none" disabled={contactForm.sending || contactForm.sent} />
                    
                    {contactForm.sent ? (
                      <div className="w-full py-3 text-sm flex justify-center items-center gap-2 text-green-400 font-bold bg-green-500/10 border border-green-500/30 rounded-lg">
                        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" /></svg>
                        Message Sent Successfully!
                      </div>
                    ) : (
                      <button 
                        disabled={contactForm.sending}
                        onClick={async () => {
                          if (!contactForm.name || !contactForm.message) {
                            alert('Please fill out your name and message to send an email.');
                            return;
                          }
                          setContactForm({...contactForm, sending: true});
                          try {
                            const response = await fetch(`${API_BASE}/api/contact`, {
                              method: 'POST',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify({
                                name: contactForm.name,
                                email: contactForm.email || 'No email provided',
                                message: contactForm.message
                              })
                            });
                            const data = await response.json();
                            if (response.ok) {
                              setContactForm({...contactForm, sending: false, sent: true});
                              setTimeout(() => setContactForm({name: '', email: '', message: '', sending: false, sent: false}), 5000);
                            } else {
                              throw new Error(data.detail || 'Failed to send message');
                            }
                          } catch (error) {
                            alert('Error sending message: ' + error.message);
                            setContactForm({...contactForm, sending: false});
                          }
                        }}
                        className={`glow-button w-full py-3 text-sm flex justify-center items-center gap-2 ${contactForm.sending ? 'opacity-50 cursor-not-allowed' : ''}`}>
                        {contactForm.sending ? (
                          <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                        ) : (
                          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" /></svg>
                        )}
                        {contactForm.sending ? 'Sending...' : 'Send Message Securely'}
                      </button>
                    )}
                  </div>
                </div>

              </div>
            </div>
          </div>
        )}


        {currentView === 'help' && (
           <div className="w-full max-w-6xl mx-auto px-6 py-10 animate-in fade-in">
              <div className="flex flex-col md:flex-row gap-8 items-start">
                 
                 {/* Sidebar Navigation */}
                 <div className="w-full md:w-64 shrink-0 space-y-2">
                    <button 
                      onClick={() => setHelpSubView('guide')}
                      className={`w-full text-left px-5 py-3 rounded-xl transition-all flex items-center gap-3 ${helpSubView === 'guide' ? 'bg-blue-600 text-white shadow-lg shadow-blue-900/40' : 'bg-slate-800/40 text-slate-400 hover:bg-slate-800'}`}
                    >
                       <QuestionMarkCircleIcon className="w-5 h-5" />
                       <span className="font-bold text-sm">How to Use</span>
                    </button>
                    <button 
                      onClick={() => setHelpSubView('diseases')}
                      className={`w-full text-left px-5 py-3 rounded-xl transition-all flex items-center gap-3 ${helpSubView === 'diseases' ? 'bg-purple-600 text-white shadow-lg shadow-purple-900/40' : 'bg-slate-800/40 text-slate-400 hover:bg-slate-800'}`}
                    >
                       <MagnifyingGlassPlusIcon className="w-5 h-5" />
                       <span className="font-bold text-sm">Disease Reference</span>
                    </button>
                 </div>

                 {/* Content Area */}
                 <div className="flex-1 glass-panel p-8 border border-white/10 min-h-[600px]">
                    
                    {helpSubView === 'guide' ? (
                       <div className="space-y-8 animate-in slide-in-from-right-4 duration-300">
                          <div>
                             <h2 className="text-3xl font-bold text-white mb-2 underline decoration-blue-500 underline-offset-8">How to Use AI Medical</h2>
                             <p className="text-slate-400 mt-4">Follow these simple steps to get the most out of our dermatological analysis tools.</p>
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                             <div className="p-5 bg-white/5 rounded-2xl border border-white/10">
                                <div className="w-10 h-10 rounded-full bg-blue-500/20 flex items-center justify-center mb-4 text-blue-400 font-bold">1</div>
                                <h4 className="font-bold text-white mb-2">Step 1: Upload Image</h4>
                                <p className="text-sm text-slate-400">Navigate to 'Home' and upload a clear, well-lit dermatoscopic image of the skin lesion. For best results, ensure the lesion is centered.</p>
                             </div>
                             <div className="p-5 bg-white/5 rounded-2xl border border-white/10">
                                <div className="w-10 h-10 rounded-full bg-blue-500/20 flex items-center justify-center mb-4 text-blue-400 font-bold">2</div>
                                <h4 className="font-bold text-white mb-2">Step 2: Run Analysis</h4>
                                <p className="text-sm text-slate-400">Click 'Analyze Image'. Our AI will process the pixels to identify potential patterns. View the 'Visual AI Map' to see where the focus was.</p>
                             </div>
                             <div className="p-5 bg-white/5 rounded-2xl border border-white/10">
                                <div className="w-10 h-10 rounded-full bg-blue-500/20 flex items-center justify-center mb-4 text-blue-400 font-bold">3</div>
                                <h4 className="font-bold text-white mb-2">Step 3: Clinical Report</h4>
                                <p className="text-sm text-slate-400">Generate a PDF report that compiles the AI predictions with suggested medications and medical advice for your dermatologist.</p>
                             </div>
                             <div className="p-5 bg-white/5 rounded-2xl border border-white/10">
                                <div className="w-10 h-10 rounded-full bg-blue-500/20 flex items-center justify-center mb-4 text-blue-400 font-bold">4</div>
                                <h4 className="font-bold text-white mb-2">Step 4: Advanced Tools</h4>
                                <p className="text-sm text-slate-400">Use 'Compare' to track lesion changes over time, or complete the 'Risk Profile' for a long-term dermatological assessment.</p>
                             </div>
                          </div>

                          <div className="p-6 bg-blue-500/10 rounded-2xl border border-blue-500/20">
                             <h4 className="font-bold text-blue-300 mb-2 flex items-center gap-2">
                                <BoltIcon className="w-5 h-5" /> Pro Tip
                             </h4>
                             <p className="text-sm text-slate-300">Always ensure your lens is clean and use macro-mode if your phone supports it. Natural daylight provides the most accurate color representation for AI analysis.</p>
                          </div>
                       </div>
                    ) : (
                       <div className="space-y-8 animate-in slide-in-from-right-4 duration-300">
                          <div>
                             <h2 className="text-3xl font-bold text-white mb-2 underline decoration-purple-500 underline-offset-8">Disease & Medication Reference</h2>
                             <p className="text-slate-400 mt-4">Detailed clinical information on the primary conditions supported by our AI models.</p>
                          </div>

                          <div className="space-y-6">
                             {[
                                { 
                                  name: 'Actinic keratoses', 
                                  type: 'Pre-cancerous', 
                                  desc: 'Rough, scaly patches from sun damage. Can progress to squamous cell carcinoma.',
                                  meds: '5-Fluorouracil Cream, Imiquimod, Diclofenac Gel'
                                },
                                { 
                                  name: 'Basal cell carcinoma', 
                                  type: 'Malignant', 
                                  desc: 'Slow-growing skin cancer. Most common type, appearing as pearly bumps.',
                                  meds: 'Imiquimod, Vismodegib (Oral), Sonidegib'
                                },
                                { 
                                  name: 'Melanoma', 
                                  type: 'Highly Malignant', 
                                  desc: 'Dangerous skin cancer that can spread. Follow ABCDE rules for detection.',
                                  meds: 'Pembrolizumab (IV), Nivolumab, Targeted BRAF Inhibitors'
                                },
                                { 
                                  name: 'Benign Keratosis', 
                                  type: 'Benign', 
                                  desc: 'Harmless "stuck-on" growths common in aging. Also known as seborrheic keratosis.',
                                  meds: 'Salicylic Acid, Lactic Acid Cream, Urea (for texture)'
                                },
                                { 
                                  name: 'Dermatofibroma', 
                                  type: 'Benign', 
                                  desc: 'Firm, persistent nodules often from minor trauma like bug bites.',
                                  meds: 'Triamcinolone Cream (for itching), Clobetasol'
                                },
                                { 
                                  name: 'Melanocytic nevi', 
                                  type: 'Common Moles', 
                                  desc: 'Benign clusters of pigmented cells. Monitor for evolution.',
                                  meds: 'Hydroquinone (for pigment regulation), Azelaic Acid'
                                },
                                { 
                                  name: 'Vascular lesions', 
                                  type: 'Vascular Blemishes', 
                                  desc: 'Benign blood vessel abnormalities like cherry angiomas or hemangiomas.',
                                  meds: 'Timolol Gel, Propranolol (for active marks)'
                                }
                             ].map((d, i) => (
                                <div key={i} className="p-6 bg-slate-800/20 rounded-2xl border border-white/5 hover:border-white/20 transition-all">
                                   <div className="flex justify-between items-start mb-3">
                                      <h4 className="font-bold text-xl text-white">{d.name}</h4>
                                      <span className={`px-3 py-1 rounded-full text-[10px] uppercase font-bold tracking-widest ${d.type.includes('Malignant') ? 'bg-red-500/20 text-red-400' : 'bg-green-500/20 text-green-400'}`}>{d.type}</span>
                                   </div>
                                   <p className="text-sm text-slate-400 mb-4">{d.desc}</p>
                                   <div className="flex items-center gap-2 text-xs">
                                      <span className="text-purple-400 font-bold font-mono">COMMON MEDICATIONS:</span>
                                      <span className="text-slate-300 italic">{d.meds}</span>
                                   </div>
                                </div>
                             ))}
                          </div>
                          
                          <div className="p-6 bg-purple-500/10 rounded-2xl border border-purple-500/20 text-center">
                             <p className="text-xs text-purple-300 italic">Disclaimer: This encyclopedia is for educational reference only. AI Medical predictions do not replace a tissue biopsy by a certified pathologist.</p>
                          </div>
                       </div>
                    )}

                 </div>
              </div>
           </div>
        )}
      </main>

      {/* Futuristic Bottom Footer Panel */}
      <footer className="w-full max-w-6xl mx-auto px-6 z-10">
         <div className="glass-panel w-full rounded-full py-4 px-8 flex flex-col sm:flex-row items-center justify-between border border-blue-400/30 shadow-[0_0_30px_rgba(30,58,138,0.5)] bg-slate-900/60 object-contain">
            <div className="flex items-center gap-6">
              <div>
                <h5 className="text-base font-bold text-white tracking-wide">AI Dermatological Diagnosis Tool <span className="text-slate-400 font-normal">| Powered by Deep Learning</span></h5>
                <p className="text-xs text-slate-400 mt-1">For Educational & Research Purposes Only</p>
              </div>
            </div>
            
            <div className="flex items-center gap-6 mt-4 sm:mt-0">
               <div className="px-4 py-2 bg-slate-200/90 text-slate-900 text-xs font-bold rounded-full shadow-inner shadow-slate-400/50">
                 Developed by Ashwineuma K R & Thenmalar S
               </div>
               

            </div>
         </div>
      </footer>

    </div>
  );
}
