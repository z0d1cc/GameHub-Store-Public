import { Home } from "lucide-react";
import { Link } from "react-router-dom";

export default function NotFound() {
  return (
    <div className="flex min-h-[100dvh] flex-col items-center justify-center px-6 text-center">
      <p className="font-mono text-sm font-semibold tracking-[0.2em] text-fuchsia-300">ERROR 404</p>
      <h1 className="mt-3 font-display text-[64px] font-extrabold leading-none tracking-[-0.03em] text-white sm:text-[110px]">
        GAME <span className="text-fuchsia-300">OVER</span>
      </h1>
      <p className="mt-4 max-w-md text-sm leading-relaxed text-white/65">
        This page does not exist. Head back to the store and pick your next title.
      </p>
      <Link to="/" className="btn-primary mt-7">
        <Home className="h-5 w-5" aria-hidden="true" /> Back to the store
      </Link>
    </div>
  );
}
