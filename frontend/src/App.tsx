import { useEffect } from "react";
import { BrowserRouter, Route, Routes, useLocation } from "react-router-dom";
import { Background } from "./components/Background";
import { MotionProvider } from "./context/MotionProvider";
import { SelectionProvider } from "./context/SelectionProvider";
import { ToastProvider } from "./context/ToastProvider";
import { KioskLayout } from "./layouts/KioskLayout";
import AdminPage from "./pages/AdminPage";
import Home from "./pages/Home";
import Library from "./pages/Library";
import NotFound from "./pages/NotFound";
import OrderStatus from "./pages/OrderStatus";
import Selection from "./pages/Selection";
import Track from "./pages/Track";

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: "auto" });
  }, [pathname]);
  return null;
}

function AppRoutes() {
  return (
    <>
      <ScrollToTop />
      <Routes>
        <Route element={<KioskLayout />}>
          <Route index element={<Home />} />
          <Route path="games" element={<Library />} />
          <Route path="selection" element={<Selection />} />
          <Route path="order/:orderNumber" element={<OrderStatus />} />
          <Route path="track" element={<Track />} />
        </Route>
        <Route path="admin" element={<AdminPage />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <MotionProvider>
        <ToastProvider>
          <SelectionProvider>
            <Background />
            <div className="relative z-10">
              <AppRoutes />
            </div>
          </SelectionProvider>
        </ToastProvider>
      </MotionProvider>
    </BrowserRouter>
  );
}
