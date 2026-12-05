import React, { useState } from "react";

function FileUpload({ onComplete }) {

  const [file, setFile] = useState(null);

  const [processing, setProcessing] = useState(false);

  const [progress, setProgress] = useState(0);


  const handleFile = (selectedFile) => {

    if (!selectedFile) return;

    if (selectedFile.type !== "application/pdf") {

      alert("Please upload a PDF file.");

      return;
    }

    setFile(selectedFile);

  };


  const handleDrop = (e) => {

    e.preventDefault();

    const droppedFile = e.dataTransfer.files[0];

    handleFile(droppedFile);

  };


  const processDocument = () => {

    if (!file) {

      alert("Please select a PDF first.");

      return;
    }


    setProcessing(true);

    let value = 0;

    const interval = setInterval(() => {

      value += 10;

      setProgress(value);

      if (value >= 100) {

        clearInterval(interval);

        setTimeout(() => {

          setProcessing(false);

          alert(
            "Document processed successfully!"
          );

          onComplete();

        }, 500);

      }

    }, 200);

  };


  return (

    <div className="upload-panel mb-5">

      <h4 className="fw-bold">
        Upload Document
      </h4>

      <p className="text-muted">
        Upload a PDF containing invoices,
        reports or other complex documents.
      </p>


      {!processing && (

        <>

          <div
            className="upload-area"
            onDragOver={(e) => e.preventDefault()}
            onDrop={handleDrop}
          >

            <div className="upload-symbol">
              PDF
            </div>

            <h5>
              Drag & Drop your PDF
            </h5>

            <p className="text-muted">
              or select a file from your computer
            </p>


            <input
              type="file"
              accept=".pdf"
              id="pdfUpload"
              hidden
              onChange={(e) =>
                handleFile(e.target.files[0])
              }
            />


            <label
              htmlFor="pdfUpload"
              className="btn btn-outline-primary"
            >
              Choose PDF
            </label>

          </div>


          {file && (

            <div className="selected-file mt-3">

              <div>

                <strong>
                  {file.name}
                </strong>

                <small className="text-muted d-block">
                  {(file.size / 1024 / 1024).toFixed(2)}
                  {" "}MB
                </small>

              </div>


              <button
                className="btn btn-primary"
                onClick={processDocument}
              >
                Process Document
              </button>

            </div>

          )}

        </>

      )}


      {processing && (

        <div className="processing-box">

          <h5>
            Processing your document...
          </h5>

          <p className="text-muted">
            Our system is analyzing the document layout
            and extracting information.
          </p>


          <div className="progress mb-3">

            <div
              className="progress-bar progress-bar-striped progress-bar-animated"
              style={{ width: `${progress}%` }}
            >
              {progress}%
            </div>

          </div>


          <div className="processing-steps">

            <div className={progress >= 10 ? "done" : ""}>
              ✓ Upload PDF
            </div>

            <div className={progress >= 30 ? "done" : ""}>
              ✓ Convert PDF to image
            </div>

            <div className={progress >= 50 ? "done" : ""}>
              ✓ Analyze document layout
            </div>

            <div className={progress >= 70 ? "done" : ""}>
              ✓ Extract spatial text
            </div>

            <div className={progress >= 90 ? "done" : ""}>
              ✓ Generate structured data
            </div>

          </div>

        </div>

      )}

    </div>

  );
}

export default FileUpload;