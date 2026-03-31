import { useState } from "react";
import { CalendarDays, LogIn, Eye, EyeOff, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useAuth } from "@/contexts/AuthContext";
import { useNavigate } from "react-router-dom";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [payInfo, setPayInfo] = useState<{ message: string; payment: any } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    const result = await login(email, password);
    if (result.ok) {
      navigate("/", { replace: true });
    } else {
      if (result.payRequired) {
        setPayInfo({ message: result.message || "Your service period has ended.", payment: result.payment });
        setError("");
      } else {
        setError(result.message || "Invalid email or password");
      }
    }
  };

  return (
    <>
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
        <div className="w-full max-w-md">
          <div className="flex flex-col items-center mb-8">
            <div className="w-14 h-14 rounded-2xl bg-primary flex items-center justify-center mb-4">
              <CalendarDays className="w-8 h-8 text-primary-foreground" />
            </div>
            <h1 className="text-2xl font-bold text-foreground">RoomBook</h1>
            <p className="text-sm text-muted-foreground mt-1">Conference Room Booking Management</p>
          </div>

          <Card>
            <CardContent className="p-6 space-y-5">
              <div>
                <h2 className="text-lg font-semibold text-foreground">Welcome back</h2>
                <p className="text-sm text-muted-foreground">Sign in with your company email</p>
              </div>

              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label htmlFor="login-email" className="text-xs font-medium text-muted-foreground mb-1.5 block">Email</label>
                  <input
                    id="login-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@company.com"
                    className="w-full border border-border rounded-lg px-3 py-2.5 text-sm bg-card focus:outline-none focus:ring-2 focus:ring-ring"
                    required
                  />
                </div>
                <div>
                  <label htmlFor="login-password" className="text-xs font-medium text-muted-foreground mb-1.5 block">Password</label>
                  <div className="relative">
                    <input
                      id="login-password"
                      type={showPassword ? "text" : "password"}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full border border-border rounded-lg px-3 py-2.5 text-sm bg-card focus:outline-none focus:ring-2 focus:ring-ring pr-10"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {error && (
                  <p className="text-sm text-destructive font-medium">{error}</p>
                )}
                <Button type="submit" className="w-full gap-2">
                  <LogIn className="w-4 h-4" /> Sign In
                </Button>
              </form>

              <div className="border-t border-border pt-4">
                <p className="text-xs text-muted-foreground text-center mb-3">Seeded demo credentials</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    onClick={() => { setEmail("admin@corp.com"); setPassword("Admin@2026"); }}
                    className="text-xs border border-border rounded-lg p-3 text-left hover:bg-accent transition-colors"
                  >
                    <span className="font-semibold text-foreground block">Admin</span>
                    <span className="text-muted-foreground">admin@corp.com</span>
                  </button>
                  <button
                    onClick={() => { setEmail("employee@corp.com"); setPassword("Employee@2026"); }}
                    className="text-xs border border-border rounded-lg p-3 text-left hover:bg-accent transition-colors"
                  >
                    <span className="font-semibold text-foreground block">Employee</span>
                    <span className="text-muted-foreground">employee@corp.com</span>
                  </button>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
    </div>

    <Dialog open={!!payInfo} onOpenChange={(v) => (!v ? setPayInfo(null) : null)}>
      <DialogContent>
        <DialogHeader className="space-y-2">
          <div className="flex items-center gap-2 text-destructive">
            <AlertTriangle className="w-5 h-5" />
            <DialogTitle>Service Suspended</DialogTitle>
          </div>
          <p className="text-sm text-muted-foreground">
            {payInfo?.message || "Your service period has ended. To restore access, choose an option below."}
          </p>
        </DialogHeader>
        <div className="grid sm:grid-cols-2 gap-3">
          <div className="border border-border rounded-md p-3 bg-card">
            <p className="text-xs uppercase text-muted-foreground mb-1">Option 1</p>
            <p className="font-semibold mb-1">Contact Administrator</p>
            <p className="text-xs text-muted-foreground">Email: admin@corp.com</p>
            <p className="text-xs text-muted-foreground">Phone: +1 (800) 555-0101</p>
          </div>
          <div className="border border-border rounded-md p-3 bg-card">
            <p className="text-xs uppercase text-muted-foreground mb-1">Option 2</p>
            <p className="font-semibold mb-1">Pay Online (Razorpay)</p>
            <p className="text-xs text-muted-foreground break-all">Order: {payInfo?.payment?.gateway_order_id || "N/A"}</p>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="mt-2 w-full"
              onClick={() => window.open("https://rzp.io/l/roombook-pay", "_blank")}
            >
              Proceed to Payment
            </Button>
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => setPayInfo(null)}>Close</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
    </>
  );
}
