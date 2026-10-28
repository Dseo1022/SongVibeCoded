import express from "express";
import cors from "cors";
import axios from "axios";
import dotenv from "dotenv";

dotenv.config();

const app = express();

app.use(cors());
app.use(express.json());

const CLIENT_ID = process.env.CLIENT_ID;
const CLIENT_SECRET = process.env.CLIENT_SECRET;

const authHeader =
  "Basic " +
  Buffer.from(
    CLIENT_ID + ":" + CLIENT_SECRET
  ).toString("base64");

//
// LOGIN
//
app.post("/login", async (req, res) => {
  const code = req.body.code;

  try {
    const response = await axios.post(
      "https://accounts.spotify.com/api/token",

      new URLSearchParams({
        grant_type: "authorization_code",
        code,
        redirect_uri: "http://127.0.0.1:5173/callback"
      }),

      {
        headers: {
          Authorization: authHeader,
          "Content-Type":
            "application/x-www-form-urlencoded"
        }
      }
    );

    res.json({
      access_token: response.data.access_token,
      refresh_token: response.data.refresh_token,
      expires_in: response.data.expires_in
    });
  } catch (err) {
    console.log(err.response?.data || err.message);

    res.sendStatus(400);
  }
});

//
// REFRESH TOKEN
//
app.post("/refresh", async (req, res) => {
  const refreshToken = req.body.refresh_token;

  try {
    const response = await axios.post(
      "https://accounts.spotify.com/api/token",

      new URLSearchParams({
        grant_type: "refresh_token",
        refresh_token: refreshToken
      }),

      {
        headers: {
          Authorization: authHeader,
          "Content-Type":
            "application/x-www-form-urlencoded"
        }
      }
    );

    res.json({
      access_token: response.data.access_token,
      refresh_token: response.data.refresh_token,
      expires_in: response.data.expires_in
    });
  } catch (err) {
    console.log(err.response?.data || err.message);

    res.sendStatus(400);
  }
});

app.listen(3001, () => {
  console.log("Server running on port 3001");
});