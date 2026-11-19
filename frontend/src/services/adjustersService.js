import api from "./api";

export const getAdjusters = () => api.get("/adjusters/");

export const createAdjuster = (data) =>
  api.post("/adjusters/", data);

export const updateAdjuster = (id, data) =>
  api.put(`/adjusters/${id}`, data);

export const deleteAdjuster = (id) =>
  api.delete(`/adjusters/${id}`);
