import { Tabs, router } from "expo-router";
import { useEffect } from "react";
import { View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useUserStore } from "../../stores/user/useUserStore";

const UserLayout = () => {
  const { isAuthenticated, hasHydrated } = useUserStore();

  useEffect(() => {
    if (hasHydrated && !isAuthenticated) {
      router.replace("/");
    }
  }, [hasHydrated, isAuthenticated]);

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarStyle: {
          backgroundColor: "#09090B",
          borderTopColor: "#23232B",
          borderTopWidth: 1,
          height: 66,
          paddingBottom: 8,
          paddingTop: 8,
        },
        tabBarActiveTintColor: "#F4F4F5",
        tabBarInactiveTintColor: "#71717A",
        tabBarLabelStyle: {
          fontSize: 12,
          fontWeight: "400",
        },
        tabBarItemStyle: {
          paddingHorizontal: 2,
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "Home",
          tabBarIcon: ({ color, focused }) => (
            <Ionicons
              name={focused ? "home" : "home-outline"}
              size={20}
              color={typeof color === "string" ? color : focused ? "#F4F4F5" : "#71717A"}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="search"
        options={{
          title: "Search",
          tabBarIcon: ({ color, focused }) => (
            <Ionicons
              name={focused ? "search" : "search-outline"}
              size={20}
              color={typeof color === "string" ? color : focused ? "#F4F4F5" : "#71717A"}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="capture"
        options={{
          title: "",
          tabBarIcon: ({ focused }) => (
            <View
              className={`mt-2 h-10 w-10 items-center justify-center rounded-xl ${
                focused ? "bg-orbi-primaryDark" : "bg-orbi-primary"
              }`}
            >
              <Ionicons name="add" size={22} color="#FFFFFF" />
            </View>
          ),
        }}
      />
      <Tabs.Screen
        name="collections"
        options={{
          title: "Collections",
          tabBarIcon: ({ color, focused }) => (
            <Ionicons
              name={focused ? "folder" : "folder-outline"}
              size={20}
              color={typeof color === "string" ? color : focused ? "#F4F4F5" : "#71717A"}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: "Profile",
          tabBarIcon: ({ color, focused }) => (
            <Ionicons
              name={focused ? "person" : "person-outline"}
              size={20}
              color={typeof color === "string" ? color : focused ? "#F4F4F5" : "#71717A"}
            />
          ),
        }}
      />
    </Tabs>
  );
};

export default UserLayout;
