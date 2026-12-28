import { Image } from "react-native";

type OrbiMarkProps = {
  size?: "sm" | "md" | "lg";
  className?: string;
};

const OrbiMark = ({ size = "md", className = "" }: OrbiMarkProps) => {
  const side = { sm: 36, md: 48, lg: 72 }[size];
  return (
    <Image
      source={require("../../assets/orbi.png")}
      accessibilityLabel="Orbi"
      className={className}
      style={{ width: side, height: side, borderRadius: side * 0.3 }}
    />
  );
};

export default OrbiMark;
