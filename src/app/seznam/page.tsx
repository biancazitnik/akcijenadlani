import { ShoppingList } from "@/components/ShoppingList";
export const metadata = { title: "Seznam za nakup" };
export default function Page() {
  return (
    <div className="wrap py-6 max-w-3xl">
      <h1 className="text-3xl font-extrabold mb-1">Seznam za nakup</h1>
      <p className="text-muted mb-4">Izdelki so razporejeni po trgovinah. Ko izdelek kupite, ga obkljukajte. Seznam je shranjen samo v tem brskalniku, zato ga na drugi napravi ne vidite.</p>
      <ShoppingList />
    </div>
  );
}
