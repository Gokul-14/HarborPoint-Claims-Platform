import api from "./api";

export const getPayments = () => api.get("/payments/");
export const createPayment = (data) => api.post("/payments/", data);
export const updatePayment = (id, data) => api.put(`/payments/${id}`, data);
export const deletePayment = (id) => api.delete(`/payments/${id}`);

export const createPaymentRequest = (taskId, formData) =>
  api.post(`/payments/tasks/${taskId}/request`, formData);

export const getPaymentRequests = () => api.get("/payments/requests");

export const approvePaymentRequest = (id) =>
  api.post(`/payments/requests/${id}/approve`);

export const getPaymentRequestDocument = (id) =>
  api.get(`/payments/requests/${id}/document`, {
    responseType: "blob",
  });

export const getPaymentRequestDetails = (id) =>
  api.get(`/payments/requests/${id}`);

export const updatePaymentRequest = (id, formData) =>
  api.put(`/payments/requests/${id}`, formData);


export const uploadPaymentDocument = (id, formData) =>
  api.post(`/payments/${id}/document`, formData);

export const getPaymentProof = (id) =>
  api.get(`/payments/${id}/document`, {
    responseType: "blob",
  });
