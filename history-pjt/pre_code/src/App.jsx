import { HashRouter as Router, Routes, Route } from 'react-router-dom';
import AdminPage from "./pages/AdminPage/AdminPage"
import ChatPage from './pages/ChatPage/ChatPage';
import ChoicePage from './pages/ChoicePage/ChoicePage';
import LoadingPage from './pages/LoadingPage/LoadingPage';
import SplashPage from './pages/SplashPage/SplashPage';

function App() {
  console.log('App component rendering');

  return (
    <Router>
      <div className="min-h-screen bg-gray-100">
        <Routes>
          <Route path="/" element={<SplashPage />} />
          <Route path="/choice" element={<ChoicePage />} />
          <Route path="/loading" element={<LoadingPage />} />
          <Route path="/chat" element={<ChatPage />} />
          <Route path="/admin" element={<AdminPage />} />
        </Routes>
      </div>
    </Router>
  );
}

export default App;