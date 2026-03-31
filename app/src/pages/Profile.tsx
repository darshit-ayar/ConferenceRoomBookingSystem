import { useAuth } from "@/contexts/AuthContext";
import { Card, CardContent } from "@/components/ui/card";

export default function Profile() {
  const { user } = useAuth();
  if (!user) return null;
  return (
    <Card>
      <CardContent className="p-6 space-y-2">
        <h1 className="text-xl font-bold">Profile</h1>
        <div className="text-sm">Name: {user.name}</div>
        <div className="text-sm">Email: {user.email}</div>
        <div className="text-sm">Role: {user.role}</div>
        <div className="text-sm">Department: {user.department}</div>
      </CardContent>
    </Card>
  );
}
