import React, { useState } from "react";
import Sidebar from "../components/Sidebar";

function Dashboard({ onNavigate }) {
  const [selectedFile, setSelectedFile] = useState(null);
  const [isProcessing, setIsProcessing] = useState(false);

  const handleFileChange = (event) => {
    const file = event.target.files[0];

    if (!file) return;

    if (file.type !== "application/pdf") {
      alert("Please upload a PDF file.");
      return;
    }

    setSelectedFile(file);
  };

  const handleProcess = () => {
    if (!selectedFile) {
      alert("Please select a PDF document first.");
      return;
    }

    setIsProcessing(true);

    setTimeout(() => {
      setIsProcessing(false);
      alert("Document processing completed successfully.");
    }, 2000);
  };

  const handleLogout = () => {
    localStorage.removeItem("idpUser");
    onNavigate("home");
  };

  return (
    <div className="dashboard-page">

      <Sidebar
        activePage="dashboard"
        onNavigate={onNavigate}
        onLogout={handleLogout}
      />

      <main className="dashboard-main">

        {/* Header */}
     <header className="dashboard-header">

  <div>
    <p className="page-label">OVERVIEW</p>
    <h1>Dashboard</h1>
  </div>

  <div className="dashboard-header-actions">

    {/* Notification */}
    <button
      className="header-icon-button"
      onClick={() => alert("No new notifications")}
      title="Notifications"
    >
      🔔
      <span className="notification-dot"></span>
    </button>

    {/* Refresh */}
    <button
      className="header-icon-button"
      onClick={() => window.location.reload()}
      title="Refresh Dashboard"
    >
      ↻
    </button>

    {/* System Status */}
    <div className="system-status">
      <span className="status-dot"></span>

      <div>
        <strong>System Online</strong>
        <span>All services running</span>
      </div>
    </div>

  </div>

</header>

        {/* Welcome */}
        <section className="dashboard-welcome">

          <div>
            <span className="welcome-tag">DOCUMENT INTELLIGENCE</span>

            <h2>Welcome back, Harman! 👋</h2>

            <p>
              Upload your documents and let our intelligent pipeline
              extract structured information automatically.
            </p>
          </div>

          <div className="welcome-decoration">
            <div className="decoration-card">PDF</div>
            <div className="decoration-arrow">→</div>
            <div className="decoration-card">AI</div>
            <div className="decoration-arrow">→</div>
            <div className="decoration-card">JSON</div>
          </div>

        </section>

        {/* Statistics */}
        <section className="dashboard-stats">

          <div className="stat-card">
            <div className="stat-icon">▤</div>
            <div>
              <span>Total Documents</span>
              <strong>12</strong>
            </div>
          </div>

          <div className="stat-card">
            <div className="stat-icon">✓</div>
            <div>
              <span>Processed</span>
              <strong>10</strong>
            </div>
          </div>

          <div className="stat-card">
            <div className="stat-icon">◌</div>
            <div>
              <span>Processing</span>
              <strong>1</strong>
            </div>
          </div>

          <div className="stat-card">
            <div className="stat-icon">⌕</div>
            <div>
              <span>Queries</span>
              <strong>36</strong>
            </div>
          </div>

        </section>

        {/* Main Grid */}
        <section className="dashboard-grid">

          {/* Upload */}
          <div className="upload-card">

            <div className="section-heading">
              <div>
                <span className="section-label">START PROCESSING</span>
                <h2>Upload Document</h2>
              </div>

              <span className="pdf-badge">PDF</span>
            </div>

            <label className="upload-zone">

              <input
                type="file"
                accept=".pdf"
                onChange={handleFileChange}
              />

              <div className="upload-icon">↑</div>

              <h3>
                {selectedFile
                  ? selectedFile.name
                  : "Drop your PDF here"}
              </h3>

              <p>
                {selectedFile
                  ? "PDF selected successfully"
                  : "or click to browse from your computer"}
              </p>

              <span>Maximum file size: 10 MB</span>

            </label>

            <button
              className="process-button"
              onClick={handleProcess}
              disabled={isProcessing}
            >
              {isProcessing ? "Processing..." : "Process Document →"}
            </button>

          </div>

          {/* Pipeline */}
          <div className="pipeline-card">

            <div className="section-heading">
              <div>
                <span className="section-label">AI WORKFLOW</span>
                <h2>Processing Pipeline</h2>
              </div>
            </div>

            <div className="pipeline">

              <div className="pipeline-step completed">
                <div className="pipeline-number">1</div>
                <div>
                  <strong>PDF Upload</strong>
                  <span>Document received</span>
                </div>
              </div>

              <div className="pipeline-line"></div>

              <div className="pipeline-step completed">
                <div className="pipeline-number">2</div>
                <div>
                  <strong>Layout Analysis</strong>
                  <span>Detecting document regions</span>
                </div>
              </div>

              <div className="pipeline-line"></div>

              <div className="pipeline-step active">
                <div className="pipeline-number">3</div>
                <div>
                  <strong>Spatial OCR</strong>
                  <span>Extracting text & coordinates</span>
                </div>
              </div>

              <div className="pipeline-line"></div>

              <div className="pipeline-step">
                <div className="pipeline-number">4</div>
                <div>
                  <strong>Structured JSON</strong>
                  <span>Creating structured data</span>
                </div>
              </div>

              <div className="pipeline-line"></div>

              <div className="pipeline-step">
                <div className="pipeline-number">5</div>
                <div>
                  <strong>MongoDB</strong>
                  <span>Saving processed data</span>
                </div>
              </div>

            </div>

          </div>

        </section>

        {/* Recent Documents */}
        <section className="recent-documents">

          <div className="section-heading">
            <div>
              <span className="section-label">DOCUMENT HISTORY</span>
              <h2>Recent Documents</h2>
            </div>

            <button
              className="view-all-button"
              onClick={() => onNavigate("documents")}
            >
              View All →
            </button>
          </div>

          <div className="documents-table">

            <div className="document-row document-header">
              <span>DOCUMENT</span>
              <span>DATE</span>
              <span>STATUS</span>
              <span>ACTION</span>
            </div>

            <div className="document-row">
              <div className="document-name">
                <div className="file-icon">PDF</div>
                <strong>Invoice_2026.pdf</strong>
              </div>

              <span>02 Oct 2026</span>

              <span className="status completed-status">
                Completed
              </span>

              <button className="document-action">
                View
              </button>
            </div>

            <div className="document-row">
              <div className="document-name">
                <div className="file-icon">PDF</div>
                <strong>Report_Q3.pdf</strong>
              </div>

              <span>01 Oct 2026</span>

              <span className="status processing-status">
                Processing
              </span>

              <button className="document-action">
                View
              </button>
            </div>

            <div className="document-row">
              <div className="document-name">
                <div className="file-icon">PDF</div>
                <strong>Application_Form.pdf</strong>
              </div>

              <span>29 Sep 2026</span>

              <span className="status completed-status">
                Completed
              </span>

              <button className="document-action">
                View
              </button>
            </div>

          </div>

        </section>

      </main>
    </div>
  );
}

export default Dashboard;