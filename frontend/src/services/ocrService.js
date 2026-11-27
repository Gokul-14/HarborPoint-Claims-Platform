
import api from "./api";

export const verifyCustomerDocument = (customerId, documentType) =>
  api.post(
    `/ocr/customers/${customerId}/verify/${documentType}`
  );

export const verifySelectedCustomerDocument = (
  customerId,
  documentType,
  file
) => {
  const formData = new FormData();

  formData.append("document", file);

  return api.post(
    `/ocr/customers/${customerId}/verify-selected/${documentType}`,
    formData
  );
};

export const verifyNewCustomerDocument = (
  customerName,
  customerAddress,
  documentType,
  file
) => {
  const formData = new FormData();

  formData.append("customer_name", customerName);
  formData.append("customer_address", customerAddress || "");
  formData.append("document", file);

  return api.post(
    `/ocr/customers/verify-new/${documentType}`,
    formData
  );
};

export const extractNewCustomerAadhaar = (file) => {
  const formData = new FormData();

  formData.append("document", file);

  return api.post(
    "/ocr/customers/extract-aadhaar",
    formData
  );
};

// Extract PAN holder name before customer verification.
export const extractNewCustomerPan = (file) => {
  const formData = new FormData();

  formData.append("document", file);

  return api.post(
    "/ocr/customers/extract-pan",
    formData
  );
};
