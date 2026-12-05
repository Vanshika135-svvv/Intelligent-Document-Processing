import React, { useState } from "react";

function ChatBox({ document }) {

  const [question, setQuestion] = useState("");

  const [messages, setMessages] = useState([

    {
      type: "ai",
      text:
        "Hello! I can answer questions about this document."
    }

  ]);


  const askQuestion = () => {

    if (!question.trim()) return;


    const userMessage = {

      type: "user",

      text: question

    };


    setMessages(prev => [
      ...prev,
      userMessage
    ]);


    const currentQuestion =
      question.toLowerCase();


    let answer =
      "I couldn't find that information in the document.";


    if (
      currentQuestion.includes("total")
    ) {

      answer =
        `The total amount is ${document.total}.`;

    }


    else if (
      currentQuestion.includes("invoice")
    ) {

      answer =
        `The invoice number is ${document.invoiceNumber}.`;

    }


    else if (
      currentQuestion.includes("customer")
    ) {

      answer =
        `The customer is ${document.customer}.`;

    }


    else if (
      currentQuestion.includes("product")
    ) {

      answer =
        "The products are " +
        document.data.items
          .map(item => item.product)
          .join(", ") +
        ".";

    }


    setTimeout(() => {

      setMessages(prev => [

        ...prev,

        {
          type: "ai",
          text: answer
        }

      ]);

    }, 500);


    setQuestion("");

  };


  return (

    <div className="chat-card">

      <div className="chat-header">

        <div>

          <h5>
            Ask your document
          </h5>

          <small>
            Answers are based on the uploaded PDF
          </small>

        </div>

        <span className="ai-status">
          AI Ready
        </span>

      </div>


      <div className="chat-messages">

        {messages.map((message, index) => (

          <div
            key={index}
            className={
              message.type === "user"
                ? "message user-message"
                : "message ai-message"
            }
          >

            {message.text}

          </div>

        ))}

      </div>


      <div className="chat-input">

        <input
          type="text"
          className="form-control"
          placeholder="Ask something about this document..."
          value={question}
          onChange={(e) =>
            setQuestion(e.target.value)
          }
          onKeyDown={(e) => {

            if (e.key === "Enter") {
              askQuestion();
            }

          }}
        />


        <button
          className="btn btn-primary"
          onClick={askQuestion}
        >
          Send
        </button>

      </div>

    </div>

  );
}

export default ChatBox;