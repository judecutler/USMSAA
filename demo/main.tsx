import { createRoot } from "react-dom/client";
import { Provider } from "@/lib/store";
import { Shell } from "@/components/ui";
import { usePath } from "@/lib/nav";
import { Home } from "@/views/Home"; import { Members, Profile } from "@/views/Members"; import { Join, SignIn } from "@/views/Join"; import { Account } from "@/views/Account";
import { ReportForm, Scholarships } from "@/views/Scholarships"; import { Schools } from "@/views/Schools"; import { Archive } from "@/views/Archive"; import { Moderate, Safety } from "@/views/Misc";
function Routes() {
  const [, a, b] = usePath().split("/");
  switch (a) {
    case "members": return b ? <Profile slug={b} /> : <Members />; case "join": return <Join />; case "signin": return <SignIn />; case "account": return <Account start={b} />;
    case "scholarships": return b ? <ReportForm /> : <Scholarships />; case "schools": return <Schools id={b} />; case "archive": return <Archive id={b} />; case "safety": return <Safety />; case "moderate": return <Moderate />; default: return <Home />;
  }
}
createRoot(document.getElementById("root")!).render(<Provider><Shell><Routes /></Shell></Provider>);
