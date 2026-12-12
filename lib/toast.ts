import { toast, type ToastOptions } from "react-toastify";

const baseOptions: ToastOptions = {
  position: "top-center",
  autoClose: 4000,
  hideProgressBar: false,
  closeOnClick: true,
  pauseOnHover: true,
};

export const showToast = {
  success: (message: string, options?: ToastOptions) =>
    toast.success(message, {
      ...baseOptions,
      className: "toast-colored toast-success",
      ...options,
    }),
  error: (message: string, options?: ToastOptions) =>
    toast.error(message, {
      ...baseOptions,
      className: "toast-colored toast-error",
      ...options,
    }),
  warning: (message: string, options?: ToastOptions) =>
    toast.warning(message, {
      ...baseOptions,
      className: "toast-colored toast-warning",
      ...options,
    }),
  info: (message: string, options?: ToastOptions) =>
    toast.info(message, {
      ...baseOptions,
      className: "toast-colored toast-info",
      ...options,
    }),
};

export { showToast as toast };
