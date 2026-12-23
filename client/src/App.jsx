import { lazy, Suspense } from 'react'
import { Routes, Route, Navigate } from 'react-router-dom'
import Login from './pages/Login'
import Signup from './pages/Signup'
import ForgotPassword from './pages/ForgotPassword'
import ResetPassword from './pages/ResetPassword'
import Lobby from './pages/Lobby'
import JoinLink from './pages/JoinLink'
import ProtectedRoute from './components/ProtectedRoute'
import HostDashboard from './pages/HostDashboard'
import AuctionBoard from './pages/AuctionBoard'
import Results from './pages/Results'
import PastAuctions from './pages/PastAuctions'
import AuctionRoundDetail from './pages/AuctionRoundDetail'
import RoomGuard from './components/RoomGuard'
import WakeNotice from './components/ui/WakeNotice'

// dev-only page with every Bidzy building block. in a production build this import is removed entirely.
const Styleguide=import.meta.env.DEV ? lazy(()=>import('./pages/Styleguide')) : null

function App() {
  return (
    <>
    <WakeNotice />
    <Routes>
      <Route path="/" element={<Navigate to="/login" replace />} />
      <Route path="/login" element={<Login />} />
      <Route path="/signup" element={<Signup />} />
      <Route path="/forgot" element={<ForgotPassword />} />
      {/* the link in the reset email: /reset#<token> */}
      <Route path="/reset" element={<ResetPassword />} />
      {/* an invite link */}
      <Route path="/join/:code" element={<JoinLink />} />
      {/* your rooms: create one or join one with a code */}
      <Route path="/lobby" element={<ProtectedRoute><Lobby /></ProtectedRoute>} />

      {/* everything inside a room. the room comes from the URL, the guard checks you're in it */}
      <Route path="/rooms/:roomId/host" element={
        <RoomGuard allowedRole="host"><HostDashboard /></RoomGuard>
      } />
      <Route path="/rooms/:roomId/board" element={
        <RoomGuard allowedRole="team"><AuctionBoard /></RoomGuard>
      } />
      <Route path="/rooms/:roomId/results" element={
        <RoomGuard><Results /></RoomGuard>
      } />
      <Route path="/rooms/:roomId/history" element={
        <RoomGuard><PastAuctions /></RoomGuard>
      } />
      <Route path="/rooms/:roomId/history/:id" element={
        <RoomGuard><AuctionRoundDetail /></RoomGuard>
      } />
      {Styleguide && (
        <Route path="/styleguide" element={<Suspense fallback={null}><Styleguide /></Suspense>} />
      )}
      <Route path="*" element={<Navigate to="/login" replace />} />

    </Routes>
    </>
  )
}

export default App
