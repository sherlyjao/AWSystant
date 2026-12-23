public class Greeting {
    public String greet() {
        return "Hello";
    }

    public static void main(String[] args) {
        System.out.println(new Greeting().greet());
    }
}
