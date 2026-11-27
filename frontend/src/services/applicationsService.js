import api from "./api";

// Client: submit an insurance application
export const submitApplication = (data) =>
  api.post("/applications/", data);

// Client: get only the logged-in client's applications
export const getMyApplications = () =>
  api.get("/applications/mine");

// Admin: get all submitted applications
export const getApplications = () =>
  api.get("/applications/");

// Admin or owning Client: get one application's full details
export const getApplication = (applicationId) =>
  api.get(`/applications/${applicationId}`);

// Admin: review, approve or reject an application
export const reviewApplication = (applicationId, data) =>
  api.patch(`/applications/${applicationId}/review`, data);
