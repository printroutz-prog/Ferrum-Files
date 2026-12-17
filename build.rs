fn main() {
    println!("cargo:rerun-if-changed=ferrum.ico");
    winres::WindowsResource::new()
        .set_icon("ferrum.ico")
        .set("FileDescription", "Ferrum Files")
        .set("ProductName", "Ferrum Files")
        .compile()
        .expect("Windows SDK resources");
}
