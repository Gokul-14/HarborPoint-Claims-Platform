import api from "./api";

export const getTasks = () => api.get("/tasks/");
export const getTask = (id) => api.get(`/tasks/${id}`);
export const createTask = (data) => api.post("/tasks/", data);
export const updateTask = (id, data) => api.put(`/tasks/${id}`, data);
export const deleteTask = (id) => api.delete(`/tasks/${id}`);
export const rejectTask = (id) => api.post(`/tasks/${id}/reject`);
export const submitTask = (id, formData) =>
  api.post(`/tasks/${id}/submit`, formData);
export const getTaskUpload = (id, imageType) =>
  api.get(`/tasks/${id}/uploads/${imageType}`, { responseType: "blob" });
