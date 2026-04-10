import { BrowserRouter, Routes, Route } from 'react-router-dom'
import { AuthProvider, useAuth } from './AuthContext'
import LoginPage from './LoginPage'
import CallMonitor from './CallMonitor'
import AuditForm from './AuditForm'
import './App.css'

function AppInner() {
  const { currentUser } = useAuth()
  return (
    <Routes>
      <Route path="/" element={currentUser ? <CallMonitor /> : <LoginPage />} />
      <Route path="/audit" element={<AuditForm />} />
    </Routes>
  )
}

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <div className="app-root">
          <AppInner />
        </div>
      </AuthProvider>
    </BrowserRouter>
  )
}

export default App
