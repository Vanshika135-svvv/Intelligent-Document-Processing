const API_URL = "http://localhost:5000/api";


export async function loginUser(data) {

  const response = await fetch(
    `${API_URL}/auth/login`,
    {
      method: "POST",

      headers: {
        "Content-Type": "application/json"
      },

      body: JSON.stringify(data)
    }
  );


  return response.json();
}


export async function signupUser(data) {

  const response = await fetch(
    `${API_URL}/auth/signup`,
    {
      method: "POST",

      headers: {
        "Content-Type": "application/json"
      },

      body: JSON.stringify(data)
    }
  );


  return response.json();
}


export async function uploadDocument(file) {

  const formData = new FormData();

  formData.append("file", file);


  const response = await fetch(
    `${API_URL}/documents/upload`,
    {
      method: "POST",
      body: formData
    }
  );


  return response.json();
}


export async function askQuestion(
  documentId,
  question
) {

  const response = await fetch(
    `${API_URL}/chat/${documentId}`,
    {
      method: "POST",

      headers: {
        "Content-Type": "application/json"
      },

      body: JSON.stringify({
        question
      })
    }
  );


  return response.json();
}