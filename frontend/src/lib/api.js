import axios from "axios";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
export const API = `${BACKEND_URL}/api`;

export const api = axios.create({ baseURL: API });

api.interceptors.request.use((config) => {
  const token = localStorage.getItem("rera_token");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

export const formatINR = (n) => {
  if (n === null || n === undefined) return "—";
  const num = Number(n);
  if (num >= 1_00_00_000) return `₹${(num / 1_00_00_000).toFixed(2)} Cr`;
  if (num >= 1_00_000) return `₹${(num / 1_00_000).toFixed(2)} L`;
  return `₹${num.toLocaleString("en-IN")}`;
};

export const formatShortINR = (n) => {
  if (!n && n !== 0) return "—";
  const num = Number(n);
  if (num >= 1_00_00_000) return `${(num / 1_00_00_000).toFixed(1)}Cr`;
  if (num >= 1_00_000) return `${(num / 1_00_000).toFixed(1)}L`;
  return num.toLocaleString("en-IN");
};
