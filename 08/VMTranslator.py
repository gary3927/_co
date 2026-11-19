import sys
import os

label_counter = 0
call_counter = 0
current_function = ""

def write_call(func_name, num_args):
    global call_counter
    ret_label = f"{func_name}$ret.{call_counter}"
    call_counter += 1

    asm = [
        f"// call {func_name} {num_args}",
        f"@{ret_label}", "D=A", "@SP", "A=M", "M=D", "@SP", "M=M+1", # push returnAddress
    ]
    for seg in ("LCL", "ARG", "THIS", "THAT"):
        asm += [f"@{seg}", "D=M", "@SP", "A=M", "M=D", "@SP", "M=M+1"]

    asm += [
        "@SP", "D=M", "@5", "D=D-A", f"@{num_args}", "D=D-A", "@ARG", "M=D", # ARG = SP - 5 - n
        "@SP", "D=M", "@LCL", "M=D",                                        # LCL = SP
        f"@{func_name}", "0;JMP",                                           # goto f
        f"({ret_label})"                                                    # (returnAddress)
    ]
    return "\n".join(asm) + "\n"

def write_init():
    asm = [
        "// Bootstrap code",
        "@256", "D=A", "@SP", "M=D"
    ]
    return "\n".join(asm) + "\n" + write_call("Sys.init", "0")

def translate_line(line, filename):
    global label_counter, current_function
    line = line.split('//')[0].strip()
    if not line:
        return ""

    parts = line.split()
    cmd = parts[0]
    asm = [f"// {line}"]
    seg_map = {"local": "LCL", "argument": "ARG", "this": "THIS", "that": "THAT"}

    if cmd == "push":
        segment, index = parts[1], parts[2]
        if segment == "constant":
            asm += [f"@{index}", "D=A"]
        elif segment in seg_map:
            asm += [f"@{seg_map[segment]}", "D=M", f"@{index}", "A=D+A", "D=M"]
        elif segment == "temp":
            asm += [f"@{5 + int(index)}", "D=M"]
        elif segment == "pointer":
            target = "THIS" if index == "0" else "THAT"
            asm += [f"@{target}", "D=M"]
        elif segment == "static":
            asm += [f"@{filename}.{index}", "D=M"]
        asm += ["@SP", "A=M", "M=D", "@SP", "M=M+1"]

    elif cmd == "pop":
        segment, index = parts[1], parts[2]
        if segment in seg_map:
            asm += [f"@{seg_map[segment]}", "D=M", f"@{index}", "D=D+A", "@R13", "M=D"]
            asm += ["@SP", "AM=M-1", "D=M", "@R13", "A=M", "M=D"]
        elif segment == "temp":
            asm += ["@SP", "AM=M-1", "D=M", f"@{5 + int(index)}", "M=D"]
        elif segment == "pointer":
            target = "THIS" if index == "0" else "THAT"
            asm += ["@SP", "AM=M-1", "D=M", f"@{target}", "M=D"]
        elif segment == "static":
            asm += ["@SP", "AM=M-1", "D=M", f"@{filename}.{index}", "M=D"]

    elif cmd in ("add", "sub", "and", "or"):
        op_map = {"add": "M=D+M", "sub": "M=M-D", "and": "M=D&M", "or": "M=D|M"}
        asm += ["@SP", "AM=M-1", "D=M", "A=A-1", op_map[cmd]]

    elif cmd in ("neg", "not"):
        op_map = {"neg": "M=-M", "not": "M=!M"}
        asm += ["@SP", "A=M-1", op_map[cmd]]

    elif cmd in ("eq", "gt", "lt"):
        jmp_map = {"eq": "JEQ", "gt": "JGT", "lt": "JLT"}
        uid = label_counter
        label_counter += 1
        asm += [
            "@SP", "AM=M-1", "D=M", "A=A-1", "D=M-D",
            f"@TRUE_{uid}", f"D;{jmp_map[cmd]}",
            "@SP", "A=M-1", "M=0",
            f"@END_{uid}", "0;JMP",
            f"(TRUE_{uid})", "@SP", "A=M-1", "M=-1",
            f"(END_{uid})"
        ]

    # --- 第 8 章新增指令 ---
    elif cmd == "label":
        label_name = f"{current_function}${parts[1]}" if current_function else parts[1]
        asm += [f"({label_name})"]

    elif cmd == "goto":
        label_name = f"{current_function}${parts[1]}" if current_function else parts[1]
        asm += [f"@{label_name}", "0;JMP"]

    elif cmd == "if-goto":
        label_name = f"{current_function}${parts[1]}" if current_function else parts[1]
        asm += ["@SP", "AM=M-1", "D=M", f"@{label_name}", "D;JNE"]

    elif cmd == "function":
        current_function = parts[1]
        num_locals = int(parts[2])
        asm += [f"({current_function})"]
        for _ in range(num_locals):
            asm += ["@0", "D=A", "@SP", "A=M", "M=D", "@SP", "M=M+1"]

    elif cmd == "call":
        return write_call(parts[1], parts[2])

    elif cmd == "return":
        asm += [
            "@LCL", "D=M", "@R13", "M=D",               # endFrame (R13) = LCL
            "@5", "A=D-A", "D=M", "@R14", "M=D",        # retAddr (R14) = *(endFrame - 5)
            "@SP", "AM=M-1", "D=M", "@ARG", "A=M", "M=D", # *ARG = pop()
            "@ARG", "D=M+1", "@SP", "M=D",              # SP = ARG + 1
            "@R13", "AM=M-1", "D=M", "@THAT", "M=D",    # THAT = *(endFrame - 1)
            "@R13", "AM=M-1", "D=M", "@THIS", "M=D",    # THIS = *(endFrame - 2)
            "@R13", "AM=M-1", "D=M", "@ARG", "M=D",     # ARG = *(endFrame - 3)
            "@R13", "AM=M-1", "D=M", "@LCL", "M=D",     # LCL = *(endFrame - 4)
            "@R14", "A=M", "0;JMP"                      # goto retAddr
        ]

    return "\n".join(asm) + "\n"

def main():
    input_path = sys.argv[1].rstrip("/\\")

    if os.path.isdir(input_path):
        # 傳入的是資料夾：找出所有 .vm 檔並加上 Bootstrap code
        dir_name = os.path.basename(input_path)
        output_path = os.path.join(input_path, f"{dir_name}.asm")
        vm_files = [os.path.join(input_path, f) for f in os.listdir(input_path) if f.endswith(".vm")]
        need_bootstrap = True
    else:
        # 傳入的是單一 .vm 檔案
        output_path = input_path.replace(".vm", ".asm")
        vm_files = [input_path]
        need_bootstrap = False

    with open(output_path, 'w', encoding='utf-8') as f_out:
        if need_bootstrap:
            f_out.write(write_init())
        for vm_file in vm_files:
            filename = os.path.splitext(os.path.basename(vm_file))[0]
            with open(vm_file, 'r', encoding='utf-8') as f_in:
                for line in f_in:
                    asm_code = translate_line(line, filename)
                    if asm_code:
                        f_out.write(asm_code)

    print(f"成功產生: {output_path}")

if __name__ == "__main__":
    main()