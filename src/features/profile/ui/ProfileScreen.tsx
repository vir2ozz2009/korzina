import { useNavigate } from "@tanstack/react-router";
import { BriefcaseBusiness, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { bootstrap } from "../../../app/bootstrap";
import { Header } from "../../../app/shell/Header";
import { QueryBoundary } from "../../../app/shell/QueryBoundary";
import { Screen } from "../../../app/shell/Screen";
import { HttpError } from "../../../shared/http-error";
import { Button } from "../../../ui/Button";
import { ListItem } from "../../../ui/ListItem";
import { Sheet } from "../../../ui/Sheet";
import { useOpenAdmin } from "../../admin";
import { ContactSheet, startContactLogin, useContact } from "../../contact";
import { useEnterCabinet } from "../../seller";
import { useLogout, useProfile } from "../api";
import { ProfileContent } from "./ProfileContent";

export function ProfileScreen() {
  const contact = useContact();
  const active = Boolean(contact.data?.phone || contact.data?.telegramLinked);
  const profile = useProfile(active);
  const logout = useLogout();
  const seller = useEnterCabinet();
  const admin = useOpenAdmin();
  const [sheet, setSheet] = useState<"telegram" | "link" | "logout">();
  const navigate = useNavigate();
  const close = () => setSheet(undefined);
  return (
    <Screen template="form" header={<Header title="Профиль" />} className="r5-region">
      <QueryBoundary query={contact} template="form">
        {() =>
          active ? (
            <QueryBoundary query={profile} template="form">
              {(person) => (
                <ProfileContent
                  person={person}
                  login={() => {
                    startContactLogin("link");
                    setSheet("link");
                  }}
                  logout={() => {
                    logout.reset();
                    setSheet("logout");
                  }}
                  work={
                    (person.sellerCabinet || person.platformAdmin) && (
                      <>
                        <h2 className="group-title work-title">Работа</h2>
                        <div className="row-group r5-work">
                          <div className="r5-kit-row">
                            {" "}
                            {person.sellerCabinet && (
                              <ListItem
                                size="lg"
                                variant="plain"
                                title="Кабинет продавца"
                                value={<></>}
                                icon={<BriefcaseBusiness size={22} />}
                                onClick={() => {
                                  if (seller.isPending) return;
                                  seller.mutate(undefined, {
                                    onSuccess: () =>
                                      void navigate({
                                        to: "/seller",
                                        search: (current) => ({ shop: current.shop, store: bootstrap?.slug }),
                                      }),
                                  });
                                }}
                              />
                            )}
                            {person.platformAdmin && (
                              <ListItem
                                size="lg"
                                variant="plain"
                                title="Админка"
                                value={<></>}
                                icon={<ShieldCheck size={22} />}
                                onClick={() => {
                                  if (admin.isPending) return;
                                  const open = () =>
                                    void navigate({ to: "/admin", search: (state) => ({ shop: state.shop }) });
                                  admin.mutate(undefined, {
                                    onSuccess: open,
                                    onError: (error) => {
                                      if (error instanceof HttpError && error.status === 401) open();
                                    },
                                  });
                                }}
                              />
                            )}
                          </div>
                        </div>
                      </>
                    )
                  }
                />
              )}
            </QueryBoundary>
          ) : (
            <ProfileContent
              login={() => {
                startContactLogin();
                setSheet("telegram");
              }}
              logout={() => {}}
            />
          )
        }
      </QueryBoundary>
      {seller.error && <p role="alert">{seller.error.message}</p>}
      {admin.error && <p role="alert">{admin.error.message}</p>}
      <ContactSheet mode={sheet === "logout" ? undefined : sheet} close={close} />
      {sheet === "logout" && (
        <Sheet
          open
          title="Выйти из профиля?"
          onOpenChange={(open) => {
            if (!open && !logout.isPending) close();
          }}
        >
          <div className="space-y-2">
            {logout.isError && <p role="alert">Не удалось выйти. {logout.error.message}</p>}
            <Button full loading={logout.isPending} onClick={() => logout.mutate(undefined, { onSuccess: close })}>
              {logout.isError ? "Повторить" : "Выйти"}
            </Button>
            {logout.isPending && <p role="status">Выходим…</p>}
            <Button full variant="secondary" onClick={close} disabled={logout.isPending}>
              Отмена
            </Button>
          </div>
        </Sheet>
      )}
    </Screen>
  );
}
