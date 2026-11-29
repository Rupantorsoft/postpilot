import type { Metadata } from "next";
import { AuthShell } from "@/components/auth/auth-shell";
import { UpdatePasswordForm } from "./update-password-form";

export const metadata: Metadata = { title: "নতুন পাসওয়ার্ড" };

export default function UpdatePasswordPage() {
  return (
    <AuthShell title="নতুন পাসওয়ার্ড দিন" subtitle="কমপক্ষে ৮ অক্ষরের একটি শক্ত পাসওয়ার্ড বেছে নিন।">
      <UpdatePasswordForm />
    </AuthShell>
  );
}
