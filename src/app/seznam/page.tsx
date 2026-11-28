import { ShoppingList } from "@/components/ShoppingList";
export const metadata = { title: "Moj seznam" };
export default function Page() {
  return (
    <div className="wrap py-6 max-w-3xl">
      <h1 className="text-3xl font-extrabold mb-1">Moj seznam</h1>
      <p className="text-muted mb-4">Shranjen je samo v tem brskalniku. Izdelek izgine s seznama, ko njegova akcija poteče.</p>
      <ShoppingList />
    </div>
  );
}
