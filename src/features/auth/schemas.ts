import { z } from "zod";

export const signUpSchema = z.object({
  email: z.email("Invalid email"),
  password: z.string().min(8, "At least 8 characters"),
  workspaceName: z
    .string()
    .trim()
    .min(1, "Required")
    .max(100, "Too long"),
});

export const signInSchema = z.object({
  email: z.email("Invalid email"),
  password: z.string().min(1, "Required"),
});

export const requestResetSchema = z.object({
  email: z.email("Invalid email"),
});

export const updatePasswordSchema = z.object({
  password: z.string().min(8, "At least 8 characters"),
});

export type SignUpInput = z.infer<typeof signUpSchema>;
export type SignInInput = z.infer<typeof signInSchema>;
export type RequestResetInput = z.infer<typeof requestResetSchema>;
export type UpdatePasswordInput = z.infer<typeof updatePasswordSchema>;
