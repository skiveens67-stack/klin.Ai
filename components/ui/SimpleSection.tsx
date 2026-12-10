import type {ReactNode} from "react";
export default function SimpleSection({title,children}:{title:string;children:ReactNode}){return <details className="klin-inside-details"><summary>{title}<span aria-hidden="true" className="klin-inside-chevron">⌄</span></summary><div className="klin-inside-detail-content">{children}</div></details>}
