import Studio from "./Studio";
import { notFound } from "next/navigation";
import "./studio.css";

export const metadata={title:"Website templates & publishing · Indie Web Dev",description:"Explore six editable industry templates, preview a site and test your inquiry inbox.",robots:{index:false,follow:false}};
export default function StudioPage(){
  if(process.env.NEXT_PUBLIC_STUDIO_REVIEW!=="1") notFound();
  return <html lang="en"><body><Studio/></body></html>;
}
