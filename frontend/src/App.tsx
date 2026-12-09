import { ConnectivityNotice } from './components/OfflineLearning'
import { PilotIntervention } from './components/PilotIntervention'
import { lazy, Suspense, useEffect } from 'react'
import { Route, Routes, useLocation } from 'react-router-dom'
import { Navbar } from './components/layout/Navbar'
import { MobileBottomNav } from './components/layout/MobileBottomNav'
import { Footer } from './components/layout/Footer'
import { ToastProvider } from './components/ui/Toast'
import { Skeleton } from './components/ui/basic'
import { ArtFormsProvider } from './lib/artForms'
import { LanguageProvider } from './lib/language'
import { AuthProvider } from './lib/auth'

import HomePage from './pages/HomePage'
const ArtFormsPage = lazy(() => import('./pages/ArtFormsPage'))
const ArtFormDetailPage = lazy(() => import('./pages/ArtFormDetailPage'))
const AnalysePage = lazy(() => import('./pages/AnalysePage'))
const ResultsPage = lazy(() => import('./pages/ResultsPage'))
const LessonPage = lazy(() => import('./pages/LessonPage'))
const LearnPage = lazy(() => import('./pages/LearnPage'))
const ActivityPage = lazy(() => import('./pages/ActivityPage'))
const ClassroomsPage = lazy(() => import('./pages/ClassroomsPage'))
const CoursesPage = lazy(() => import('./pages/CoursesPage'))
const CreatorStudioPage = lazy(() => import('./pages/CreatorStudioPage'))
const InteractiveStudioPage = lazy(() => import('./pages/InteractiveStudioPage'))
const ChatPage = lazy(() => import('./pages/ChatPage'))
const CommunityPage = lazy(() => import('./pages/CommunityPage'))
const PortfolioPage = lazy(() => import('./pages/PortfolioPage'))
const CreditsPage = lazy(() => import('./pages/CreditsPage'))
const AboutPage = lazy(() => import('./pages/AboutPage'))
const ResearchPage = lazy(() => import('./pages/ResearchPage'))
const AuthPage = lazy(() => import('./pages/AuthPage'))
const AccountPage = lazy(() => import('./pages/AccountPage'))
const TeachersPage = lazy(() => import('./pages/TeachersPage'))
const VideoDetailPage = lazy(() => import('./pages/VideoDetailPage'))
const VideoFormPage = lazy(() => import('./pages/VideoFormPage'))
const CraftspersonPage = lazy(() => import('./pages/CraftspersonPage'))
const MarketplacePage = lazy(() => import('./pages/MarketplacePage'))
const ListingDetailPage = lazy(() => import('./pages/ListingDetailPage'))
const ListingFormPage = lazy(() => import('./pages/ListingFormPage'))
const MessagesPage = lazy(() => import('./pages/MessagesPage'))
const LanguagePage = lazy(() => import('./pages/LanguagePage'))
const WorkshopsPage = lazy(() => import('./pages/WorkshopsPage'))
const ArtisanDirectoryPage = lazy(() => import('./pages/ArtisanDirectoryPage'))
const ArtisanStudioPage = lazy(() => import('./pages/ArtisanStudioPage'))
const OrdersPage = lazy(() => import('./pages/OrdersPage'))
const OperationsPage = lazy(() => import('./pages/OperationsPage'))
const RecordsPage = lazy(() => import('./pages/RecordsPage'))
const VerifyPage = lazy(() => import('./pages/VerifyPage'))
const DanceLandingPage = lazy(() => import('./pages/dance/DanceLandingPage'))
const DanceLearnPage = lazy(() => import('./pages/dance/DanceLearnPage'))
const MudraEncyclopediaPage = lazy(() => import('./pages/dance/MudraEncyclopediaPage'))
const MudraDetailPage = lazy(() => import('./pages/dance/MudraDetailPage'))
const MudraStudioPage = lazy(() => import('./pages/dance/MudraStudioPage'))
const HastaStudioPage = lazy(() => import('./pages/dance/HastaStudioPage'))
const DancePracticePage = lazy(() => import('./pages/dance/DancePracticePage'))
const DanceProgressPage = lazy(() => import('./pages/dance/DanceProgressPage'))
const DanceCoursesPage = lazy(() => import('./pages/dance/DanceCoursesPage'))
const NotFoundPage = lazy(() => import('./pages/NotFoundPage'))

function ScrollToTop() {
  const { pathname } = useLocation()
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])
  return null
}

function PageFallback() {
  return (
    <div className="container-page py-10" aria-busy="true" aria-label="Loading page">
      <Skeleton className="mb-4 h-10 w-2/3" />
      <Skeleton className="h-64 w-full" />
    </div>
  )
}

export function App() {
  return (
    <LanguageProvider><ToastProvider>
      <AuthProvider>
      <ArtFormsProvider>
        <a href="#main" className="skip-link">
          Skip to main content
        </a>
        <ScrollToTop />
        <div className="flex min-h-screen flex-col">
          <Navbar />
          <ConnectivityNotice />
          <main id="main" tabIndex={-1} className="flex-1 outline-none">
            <Suspense fallback={<PageFallback />}>
              <Routes>
                <Route path="/" element={<HomePage />} />
                <Route path="/art-forms" element={<ArtFormsPage />} />
                <Route path="/art-forms/:slug" element={<ArtFormDetailPage />} />
                <Route path="/analyse" element={<PilotIntervention><AnalysePage /></PilotIntervention>} />
                <Route path="/analysis/:id" element={<PilotIntervention><ResultsPage /></PilotIntervention>} />
                <Route path="/learn" element={<LearnPage />} />
                <Route path="/learn/:id" element={<LessonPage />} />
                <Route path="/interactive-studio" element={<InteractiveStudioPage />} />
                <Route path="/interactive-studio/:projectId" element={<InteractiveStudioPage />} />
                <Route path="/courses" element={<CoursesPage />} />
                <Route path="/courses/:courseId" element={<CoursesPage />} />
                <Route path="/courses/:courseId/lessons/:lessonId" element={<CoursesPage />} />
                <Route path="/creator-studio" element={<CreatorStudioPage />} />
                <Route path="/creator-studio/:courseId" element={<CreatorStudioPage />} />
                <Route path="/classrooms" element={<ClassroomsPage />} />
                <Route path="/classrooms/:groupId" element={<ClassroomsPage />} />
                <Route path="/notifications" element={<ActivityPage />} />
                <Route path="/chat" element={<PilotIntervention><ChatPage /></PilotIntervention>} />
                <Route path="/community" element={<CommunityPage />} />
                <Route path="/portfolio" element={<PortfolioPage />} />
                <Route path="/credits" element={<CreditsPage />} />
                <Route path="/about" element={<AboutPage />} />
                <Route path="/login" element={<AuthPage />} />
                <Route path="/signup" element={<AuthPage initial="signup" />} />
                <Route path="/account" element={<AccountPage />} />
                <Route path="/research" element={<ResearchPage />} />
                <Route path="/research/reviews/:id" element={<ResearchPage />} />
                <Route path="/teachers" element={<TeachersPage />} />
                <Route path="/teachers/new" element={<VideoFormPage />} />
                <Route path="/teachers/:id" element={<VideoDetailPage />} />
                <Route path="/teachers/:id/edit" element={<VideoFormPage />} />
                <Route path="/craftspeople/:id" element={<CraftspersonPage />} />
                <Route path="/marketplace" element={<MarketplacePage />} />
                <Route path="/marketplace/new" element={<ListingFormPage />} />
                <Route path="/marketplace/:id" element={<ListingDetailPage />} />
                <Route path="/marketplace/:id/edit" element={<ListingFormPage />} />
                <Route path="/messages" element={<MessagesPage />} />
                <Route path="/messages/:id" element={<MessagesPage />} />
                <Route path="/language" element={<LanguagePage />} />
                <Route path="/workshops" element={<WorkshopsPage />} />
                <Route path="/artisans" element={<ArtisanDirectoryPage />} />
                <Route path="/artisan-studio" element={<ArtisanStudioPage />} />
                <Route path="/orders" element={<OrdersPage />} />
                <Route path="/operations" element={<OperationsPage />} />
                <Route path="/records" element={<RecordsPage />} />
                <Route path="/verify/:id" element={<VerifyPage />} />
                <Route path="/dance" element={<DanceLandingPage />} />
                <Route path="/dance/bharatanatyam" element={<DanceLandingPage />} />
                <Route path="/dance/bharatanatyam/learn" element={<DanceLearnPage />} />
                <Route path="/dance/bharatanatyam/mudras" element={<MudraEncyclopediaPage />} />
                <Route path="/dance/bharatanatyam/mudras/:slug" element={<MudraDetailPage />} />
                <Route path="/dance/bharatanatyam/hasta-studio" element={<HastaStudioPage />} />
                <Route path="/dance/bharatanatyam/hasta-studio/:gestureSlug" element={<HastaStudioPage />} />
                <Route path="/dance/bharatanatyam/studio" element={<MudraStudioPage />} />
                <Route path="/dance/bharatanatyam/practice" element={<DancePracticePage />} />
                <Route path="/dance/bharatanatyam/progress" element={<DanceProgressPage />} />
                <Route path="/dance/bharatanatyam/courses" element={<DanceCoursesPage />} />
                <Route path="*" element={<NotFoundPage />} />
              </Routes>
            </Suspense>
          </main>
          <Footer />
        </div>
        <MobileBottomNav />
      </ArtFormsProvider>
      </AuthProvider>
    </ToastProvider></LanguageProvider>
  )
}
