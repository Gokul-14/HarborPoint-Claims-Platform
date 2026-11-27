import api from "./api";

export const getClients = () => api.get("/clients/");


// Fetch the logged-in client's own customer, policies and claims.
export const getMyClientPortal = () => api.get("/clients/me");
    
// Link or unlink a Client login to a Customer record.
export const linkClientCustomer = (userId, customerId) =>
  api.put(`/clients/${userId}/customer`, {
    customer_id: customerId,
  });



 // Generate or retrieve Client login credentials for a customer.
export const generateCustomerCredentials = (customerId) =>
  api.post(`/clients/customer/${customerId}/credentials`);


 // Reset an existing customer's Client login password.
export const resetCustomerCredentials = (customerId) =>
  api.post(`/clients/customer/${customerId}/credentials/reset`);
