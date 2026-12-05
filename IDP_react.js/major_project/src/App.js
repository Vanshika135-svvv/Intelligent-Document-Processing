import React, { useState } from "react";
import "./App.css";

import Home from "./pages/Home";
import Login from "./pages/Login";
import Signup from "./pages/Signup";

import Dashboard from "./pages/Dashboard";
import MyDocuments from "./pages/MyDocuments";
import Processing from "./pages/Processing";
import Analytics from "./pages/Analytics";
import Settings from "./pages/Settings";

function App() {

  const [currentPage, setCurrentPage] = useState("home");

  const navigateTo = (page) => {
    setCurrentPage(page);
  };

  /* Main Dashboard */
  if (currentPage === "dashboard") {
    return <Dashboard onNavigate={navigateTo} />;
  }

  /* My Documents */
  if (currentPage === "documents") {
    return <MyDocuments onNavigate={navigateTo} />;
  }

  /* Processing */
  if (currentPage === "processing") {
    return <Processing onNavigate={navigateTo} />;
  }

  /* Analytics */
  if (currentPage === "analytics") {
    return <Analytics onNavigate={navigateTo} />;
  }

  /* Settings */
  if (currentPage === "settings") {
    return <Settings onNavigate={navigateTo} />;
  }

  /* Login */
  if (currentPage === "login") {
    return <Login onNavigate={navigateTo} />;
  }

  /* Signup */
  if (currentPage === "signup") {
    return <Signup onNavigate={navigateTo} />;
  }

  /* Home */
  return (
    <Home
      onNavigate={navigateTo}
      onGetStarted={() => navigateTo("signup")}
    />
  );
}

export default App;