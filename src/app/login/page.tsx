import { redirect } from "next/navigation";
import { BedDouble, Mic2, UtensilsCrossed } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { LoginForm } from "./login-form";

export default async function LoginPage() {
  const user = await getCurrentUser();
  if (user) redirect("/dashboard");

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="relative hidden flex-col justify-between bg-slate-950 p-10 text-white lg:flex">
        <div className="flex items-center gap-3">
          <span className="grid h-11 w-11 place-items-center rounded-xl bg-emerald-500 text-sm font-black text-slate-950">
            VRK
          </span>
          <div>
            <p className="text-lg font-bold">Villa Resto Karaoke</p>
            <p className="text-xs text-emerald-400">Satu sistem, semua terkelola</p>
          </div>
        </div>
        <div>
          <h1 className="max-w-md text-3xl font-bold leading-tight">
            Kelola villa, karaoke, dan cafe tanpa bentrok jadwal.
          </h1>
          <p className="mt-3 max-w-md text-sm text-slate-400">
            Booking villa terintegrasi dengan paket karaoke dan pesanan cafe,
            lengkap dengan anti double-booking dan satu tagihan per tamu.
          </p>
          <div className="mt-8 grid grid-cols-3 gap-3 text-xs text-slate-300">
            <div className="rounded-xl border border-white/10 bg-white/5 p-3">
              <BedDouble className="mb-2 h-5 w-5 text-emerald-400" />
              Villa
            </div>
            <div className="rounded-xl border border-white/10 bg-white/5 p-3">
              <Mic2 className="mb-2 h-5 w-5 text-emerald-400" />
              Karaoke
            </div>
            <div className="rounded-xl border border-white/10 bg-white/5 p-3">
              <UtensilsCrossed className="mb-2 h-5 w-5 text-emerald-400" />
              Cafe
            </div>
          </div>
        </div>
        <p className="text-xs text-slate-500">
          © {new Date().getFullYear()} Villa Resto Karaoke
        </p>
      </div>

      <div className="flex items-center justify-center px-5 py-12">
        <div className="w-full max-w-sm">
          <div className="mb-8 lg:hidden">
            <p className="text-xl font-bold text-slate-900">Villa Resto Karaoke</p>
            <p className="text-sm text-slate-500">Masuk untuk melanjutkan</p>
          </div>
          <h2 className="text-xl font-bold text-slate-900">Masuk ke aplikasi</h2>
          <p className="mb-6 mt-1 text-sm text-slate-500">
            Gunakan akun staf yang sudah terdaftar.
          </p>
          <LoginForm />
          <div className="mt-6 rounded-lg border border-slate-200 bg-slate-50 p-3 text-[11px] leading-relaxed text-slate-500">
            <p className="font-semibold text-slate-600">Akun demo:</p>
            <p>owner@villa.local / owner123</p>
            <p>fo@villa.local / fo123</p>
            <p>cafe@villa.local / cafe123</p>
          </div>
        </div>
      </div>
    </div>
  );
}
