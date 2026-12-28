import { BrandIcons } from "@/components/BrandIcons";
import Studio from "./Studio";
import "./studio.css";

export const metadata={title:"Website templates & publishing · Indie Web Dev",description:"Explore six editable industry templates, preview a site and manage your inquiry inbox.",robots:{index:false,follow:false}};
export default function StudioPage(){
  return <html lang="en"><head><BrandIcons/></head><body><Studio/></body></html>;
}
