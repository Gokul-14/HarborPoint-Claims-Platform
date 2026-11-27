
import api from "./api";

// READ: Get all claims
export const getClaims = () => api.get("/claims/");

// READ: Get one claim
export const getClaimById = (id) => api.get(`/claims/${id}`);

// CREATE: Add a new claim
export const createClaim = (data) => api.post("/claims/", data);

// UPDATE: Edit an existing claim
export const updateClaim = (id, data) =>
  api.put(`/claims/${id}`, data);

// DELETE: Delete a claim
export const deleteClaim = (id) =>
  api.delete(`/claims/${id}`);

export const assignClaim = (id) => api.post(`/claims/${id}/done`);

export const getClaimAttachment = (claimId, attachmentId) =>
  api.get(`/claims/${claimId}/attachments/${attachmentId}`, {
    responseType: "blob",
  });


 // CLIENT: Submit an online claim with evidence files
export const submitClientClaim = (data) =>
  api.post("/claims/client", data);
